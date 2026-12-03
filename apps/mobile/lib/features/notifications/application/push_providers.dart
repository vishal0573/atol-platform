import 'dart:async';

import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/features/notifications/domain/notification_router.dart';
import 'package:atol_mobile/features/notifications/domain/push_service.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Replace with the Firebase implementation in `bootstrap` (TODO(ATOL-324)).
final pushServiceProvider = Provider<PushService>(
  (ref) => const NoopPushService(),
);

const pushPromptSeenKey = 'push_prompt_seen';

/// True when the explained permission screen should be shown once: push is
/// available, the system has not been asked yet and we have not asked.
final FutureProvider<bool> pushPromptNeededProvider =
    FutureProvider.autoDispose<bool>((ref) async {
      final push = ref.watch(pushServiceProvider);
      if (!push.isSupported) return false;
      if (ref.read(sharedPreferencesProvider).getBool(pushPromptSeenKey) ??
          false) {
        return false;
      }
      return await push.permission() == PushPermission.unknown;
    });

Future<void> markPushPromptSeen(WidgetRef ref) =>
    ref.read(sharedPreferencesProvider).setBool(pushPromptSeenKey, true);

/// Opens the screen a tapped notification points to. Watched once by the app.
/// A user who is signed out is sent to login first and then on to the screen
/// (the router keeps the target in `from`).
final pushRoutingProvider = Provider<void>((ref) {
  final push = ref.watch(pushServiceProvider);
  final flavor = ref.watch(flavorConfigProvider).flavor;
  void open(PushMessage? m) {
    if (m == null) return;
    final path = NotificationRouter.pathFor(m.data, flavor);
    if (path != null) ref.read(routerProvider).go(path);
  }

  final sub = push.opened.listen(open);
  ref.onDispose(sub.cancel);
  unawaited(push.initialMessage().then(open).catchError((_) {}));
});
