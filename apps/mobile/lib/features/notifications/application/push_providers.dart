import 'dart:async';

import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/features/auth/application/session_controller.dart';
import 'package:atol_mobile/features/notifications/application/push_coordinator.dart';
import 'package:atol_mobile/features/notifications/data/notifications_providers.dart';
import 'package:atol_mobile/features/notifications/domain/push_service.dart';
import 'package:atol_mobile/features/profile/application/me_providers.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// The no-op service unless `bootstrap` overrides it with the Firebase one
/// (only when the Firebase config files are in the build).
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

/// Opens the screen a tapped notification points to, reports it as seen, and
/// registers refreshed FCM tokens. Watched once by the app. A user who is
/// signed out is sent to login first and then on to the screen (the router
/// keeps the target in `from`); the "seen" report waits for the sign-in.
final pushRoutingProvider = Provider<PushCoordinator>((ref) {
  final coordinator = PushCoordinator(
    push: ref.watch(pushServiceProvider),
    flavor: ref.watch(flavorConfigProvider).flavor,
    open: (path) => ref.read(routerProvider).go(path),
    reportSeen: (id) =>
        ref.read(notificationsRepositoryProvider).markPushSeen(id),
    registerToken: (token) => ref
        .read(meRepositoryProvider)
        .registerCurrentDevice(
          appVersion: ref.read(appVersionProvider),
          fcmToken: token,
        ),
    isSignedIn: () =>
        ref.read(sessionControllerProvider).status ==
        SessionStatus.authenticated,
  );
  ref
    ..onDispose(() => unawaited(coordinator.dispose()))
    ..listen<Session>(sessionControllerProvider, (prev, s) {
      if (s.status == SessionStatus.authenticated &&
          prev?.status != SessionStatus.authenticated) {
        unawaited(coordinator.flushSeen());
      }
    });
  coordinator.start();
  return coordinator;
});
