import 'dart:async';

import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/features/notifications/domain/notification_router.dart';
import 'package:atol_mobile/features/notifications/domain/push_service.dart';

/// Connects push events to the app (M08 "push first, WhatsApp follows if not
/// seen"; M21):
/// - a new FCM token is registered on this device's row;
/// - an opened push goes to its screen and tells the server it was seen, so
///   the WhatsApp copy that waits is not sent.
///
/// Plain Dart with injected callbacks, so it is tested without Firebase.
/// "Seen" needs a signed-in user: a push tapped while signed out is reported
/// after sign-in, and a report that fails (offline) is tried again at the
/// next sign-in or tap.
class PushCoordinator {
  PushCoordinator({
    required this.push,
    required this.flavor,
    required this.open,
    required this.reportSeen,
    required this.registerToken,
    required this.isSignedIn,
  });

  final PushService push;
  final Flavor flavor;

  /// Navigates to a route path (the router keeps it through login).
  final void Function(String path) open;

  /// `POST /messages/:id/seen`.
  final Future<void> Function(String messageId) reportSeen;

  /// `PUT /me/devices/current` with the token.
  final Future<void> Function(String token) registerToken;
  final bool Function() isSignedIn;

  final _pendingSeen = <String>{};
  final _subs = <StreamSubscription<Object?>>[];

  void start() {
    _subs
      ..add(push.opened.listen(handleOpened))
      ..add(push.tokenRefreshed.listen(_onToken));
    unawaited(
      push
          .initialMessage()
          .then((m) {
            if (m != null) handleOpened(m);
          })
          .catchError((Object _) {}),
    );
  }

  Future<void> dispose() async {
    for (final s in _subs) {
      await s.cancel();
    }
    _subs.clear();
  }

  /// The user tapped a push (or opened it from the foreground banner).
  void handleOpened(PushMessage m) {
    final id = m.messageId;
    if (id != null) {
      _pendingSeen.add(id);
      unawaited(flushSeen());
    }
    final path = NotificationRouter.pathFor(m.data, flavor);
    if (path != null) open(path);
  }

  /// Sends the "seen" reports that are waiting. Call after sign-in.
  Future<void> flushSeen() async {
    if (!isSignedIn()) return;
    for (final id in _pendingSeen.toList()) {
      try {
        await reportSeen(id);
        _pendingSeen.remove(id);
      } on Object {
        // Offline or rejected: kept for the next try. Seen is best effort;
        // the server still sends the WhatsApp copy if it never hears.
      }
    }
  }

  Future<void> _onToken(String token) async {
    if (!isSignedIn()) return; // the sign-in registration sends the token
    try {
      await registerToken(token);
    } on Object {
      // Retried at the next start; not fatal.
    }
  }
}
