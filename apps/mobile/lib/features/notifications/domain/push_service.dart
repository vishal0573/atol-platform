import 'package:flutter/foundation.dart';

enum PushPermission { unknown, granted, denied }

/// A push the user tapped. [data] is the payload the server sent, for
/// example `{type: requirement, kind: placement, id: <uuid>}`.
@immutable
class PushMessage {
  const PushMessage(this.data);

  final Map<String, Object?> data;

  static final _idPattern = RegExp(r'^[A-Za-z0-9-]{1,64}$');

  /// Id of the message in the server's delivery log; sent back to
  /// `POST /messages/:id/seen` when the push is opened.
  String? get messageId {
    final id = data['messageId']?.toString();
    return id != null && _idPattern.hasMatch(id) ? id : null;
  }
}

/// Everything the app needs from push notifications, behind one interface.
///
/// Nothing else in the app depends on Firebase: routing and the permission
/// screen already work on this interface.
// The Firebase implementation (`FirebasePushService`) is used only when the
// Firebase config files are present in the build (docs/runbooks/push-
// notifications.md); without them `createPushService` returns the no-op one.
abstract class PushService {
  /// False for the no-op service: the permission prompt is never shown.
  bool get isSupported;

  Future<PushPermission> permission();

  /// Shows the system permission dialog (after our own explanation screen).
  Future<PushPermission> requestPermission();

  /// FCM token to register on the device row (`PUT /me/devices/current`).
  Future<String?> token();

  /// A new FCM token (first one, or after the system rotated it). Register it
  /// on the device row so the server can reach this phone.
  Stream<String> get tokenRefreshed;

  /// A notification tapped while the app was in the background.
  Stream<PushMessage> get opened;

  /// The notification that launched the app from a terminated state.
  Future<PushMessage?> initialMessage();
}

/// Used when Firebase is not configured: never prompts, never delivers.
class NoopPushService implements PushService {
  const NoopPushService();

  @override
  bool get isSupported => false;

  @override
  Future<PushPermission> permission() async => PushPermission.unknown;

  @override
  Future<PushPermission> requestPermission() async => PushPermission.unknown;

  @override
  Future<String?> token() async => null;

  @override
  Stream<String> get tokenRefreshed => const Stream.empty();

  @override
  Stream<PushMessage> get opened => const Stream.empty();

  @override
  Future<PushMessage?> initialMessage() async => null;
}
