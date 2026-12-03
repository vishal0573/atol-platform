import 'package:flutter/foundation.dart';

enum PushPermission { unknown, granted, denied }

/// A push the user tapped. [data] is the payload the server sent, for
/// example `{type: requirement, kind: placement, id: <uuid>}`.
@immutable
class PushMessage {
  const PushMessage(this.data);

  final Map<String, Object?> data;
}

/// Everything the app needs from push notifications, behind one interface.
///
/// Nothing else in the app depends on Firebase: routing and the permission
/// screen already work on this interface.
// TODO(ATOL-324): add a Firebase implementation (firebase_core and
// firebase_messaging, APNs key on iOS) once the Firebase project and its
// config files exist, then override `pushServiceProvider` in `bootstrap`.
abstract class PushService {
  /// False for the no-op service: the permission prompt is never shown.
  bool get isSupported;

  Future<PushPermission> permission();

  /// Shows the system permission dialog (after our own explanation screen).
  Future<PushPermission> requestPermission();

  /// FCM token to register on the device row (`PUT /me/devices/current`).
  Future<String?> token();

  /// A notification tapped while the app was in the background.
  Stream<PushMessage> get opened;

  /// The notification that launched the app from a terminated state.
  Future<PushMessage?> initialMessage();
}

/// Used until Firebase exists: never prompts, never delivers.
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
  Stream<PushMessage> get opened => const Stream.empty();

  @override
  Future<PushMessage?> initialMessage() async => null;
}
