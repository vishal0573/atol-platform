import 'dart:async';
import 'dart:convert';

import 'package:atol_mobile/features/notifications/domain/push_service.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';

/// Android notification channels (docs/architecture/05 s7, 11 s5). The ids
/// match what the server puts on each push.
const requirementsChannelId = 'requirements';
const criticalChannelId = 'critical';

/// Starts Firebase push, or returns the no-op service when it cannot start:
/// no `google-services.json` / `GoogleService-Info.plist` in the build (they
/// are not in git, see docs/runbooks/push-notifications.md), or any other
/// start-up error. The app works the same without push; the server then
/// reaches the person by WhatsApp.
Future<PushService> createPushService({
  required String requirementsChannelName,
  required String criticalChannelName,
}) async {
  try {
    await Firebase.initializeApp();
    final local = FlutterLocalNotificationsPlugin();
    final service = FirebasePushService(
      messaging: FirebaseMessaging.instance,
      local: local,
    );
    await service.init(
      requirementsChannelName: requirementsChannelName,
      criticalChannelName: criticalChannelName,
    );
    return service;
  } on Object catch (e) {
    debugPrint('Push disabled: $e');
    return const NoopPushService();
  }
}

/// [PushService] on `firebase_messaging`. A push that arrives while the app is
/// open is shown as a local heads-up notification, because FCM itself shows
/// nothing in the foreground; tapping it is handled like a system one.
class FirebasePushService implements PushService {
  FirebasePushService({required this.messaging, required this.local});

  final FirebaseMessaging messaging;
  final FlutterLocalNotificationsPlugin local;

  final _opened = StreamController<PushMessage>.broadcast();
  final _subs = <StreamSubscription<Object?>>[];
  var _nextId = 1;

  Future<void> init({
    required String requirementsChannelName,
    required String criticalChannelName,
  }) async {
    await local.initialize(
      settings: const InitializationSettings(
        android: AndroidInitializationSettings('@drawable/ic_stat_atol'),
        iOS: DarwinInitializationSettings(
          requestAlertPermission: false,
          requestBadgePermission: false,
          requestSoundPermission: false,
        ),
      ),
      onDidReceiveNotificationResponse: (r) {
        final data = _decode(r.payload);
        if (data != null) _opened.add(PushMessage(data));
      },
    );
    final android = local
        .resolvePlatformSpecificImplementation<
          AndroidFlutterLocalNotificationsPlugin
        >();
    await android?.createNotificationChannel(
      AndroidNotificationChannel(
        requirementsChannelId,
        requirementsChannelName,
        importance: Importance.high,
      ),
    );
    await android?.createNotificationChannel(
      AndroidNotificationChannel(
        criticalChannelId,
        criticalChannelName,
        importance: Importance.max,
      ),
    );
    _subs
      ..add(FirebaseMessaging.onMessage.listen(_showForeground))
      ..add(FirebaseMessaging.onMessageOpenedApp.listen(_onOpened));
  }

  void _onOpened(RemoteMessage m) =>
      _opened.add(PushMessage(Map<String, Object?>.of(m.data)));

  Future<void> _showForeground(RemoteMessage m) async {
    final n = m.notification;
    if (n == null) return; // data-only (silent sync): nothing to show
    final critical =
        m.data['priority'] == 'critical' ||
        m.notification?.android?.channelId == criticalChannelId;
    await local.show(
      id: _nextId++,
      title: n.title,
      body: n.body,
      notificationDetails: NotificationDetails(
        android: AndroidNotificationDetails(
          critical ? criticalChannelId : requirementsChannelId,
          critical ? criticalChannelId : requirementsChannelId,
          importance: critical ? Importance.max : Importance.high,
          priority: Priority.high,
        ),
        iOS: const DarwinNotificationDetails(),
      ),
      payload: jsonEncode(m.data),
    );
  }

  static Map<String, Object?>? _decode(String? payload) {
    if (payload == null) return null;
    try {
      final v = jsonDecode(payload);
      return v is Map ? Map<String, Object?>.from(v) : null;
    } on FormatException {
      return null;
    }
  }

  @override
  bool get isSupported => true;

  static PushPermission _map(AuthorizationStatus s) => switch (s) {
    AuthorizationStatus.authorized ||
    AuthorizationStatus.provisional => PushPermission.granted,
    AuthorizationStatus.denied ||
    AuthorizationStatus.deniedPermanently => PushPermission.denied,
    AuthorizationStatus.notDetermined => PushPermission.unknown,
  };

  @override
  Future<PushPermission> permission() async =>
      _map((await messaging.getNotificationSettings()).authorizationStatus);

  @override
  Future<PushPermission> requestPermission() async =>
      _map((await messaging.requestPermission()).authorizationStatus);

  @override
  Future<String?> token() async {
    try {
      // The server sends to this classic FCM registration token (firebase-admin);
      // the FID from `register()` is a different identifier. Revisit when the
      // SDK removes it.
      // ignore: deprecated_member_use
      return await messaging.getToken();
    } on Object {
      return null; // for example APNs not ready yet: the refresh stream follows
    }
  }

  @override
  // ignore: deprecated_member_use -- see `token()`.
  Stream<String> get tokenRefreshed => messaging.onTokenRefresh;

  @override
  Stream<PushMessage> get opened => _opened.stream;

  @override
  Future<PushMessage?> initialMessage() async {
    final m = await messaging.getInitialMessage();
    return m == null ? null : PushMessage(Map<String, Object?>.of(m.data));
  }
}
