import 'dart:async';
import 'dart:io' show Platform;

import 'package:atol_mobile/core/config/app_config_cache.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/features/auth/application/session_controller.dart';
import 'package:atol_mobile/features/notifications/application/push_providers.dart';
import 'package:atol_mobile/features/profile/application/me_providers.dart';
import 'package:device_info_plus/device_info_plus.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Human label of this phone for the device list (for example "Samsung SM-A515F").
final deviceLabelProvider = FutureProvider<String?>((ref) async {
  try {
    if (Platform.isAndroid) {
      final a = await DeviceInfoPlugin().androidInfo;
      return '${a.manufacturer} ${a.model}'.trim();
    }
    if (Platform.isIOS) return (await DeviceInfoPlugin().iosInfo).name;
  } on Object {
    // A missing label is fine.
  }
  return null;
});

/// Work done once the app is running (watched by `AtolApp`):
/// 1. gate on the last known minimum version before any network (offline);
/// 2. after sign-in: refresh `/me` (re-checks the minimum), register app
///    version and device name, and send queued outbox writes;
/// 3. send the outbox again whenever the connection returns.
final appStartupProvider = Provider<void>((ref) {
  final cachedMin = ref.read(appConfigCacheProvider).minVersion();
  if (!isVersionAllowed(ref.read(appVersionProvider), cachedMin)) {
    unawaited(
      Future.microtask(
        () => ref.read(upgradeRequiredProvider.notifier).mark(cachedMin),
      ),
    );
  }

  var registeredFor = '';
  Future<void> onSignedIn() async {
    final outbox = ref.read(outboxRepositoryProvider);
    try {
      final me = await ref.read(meProvider.future);
      if (registeredFor != me.id) {
        registeredFor = me.id;
        final name = await ref.read(deviceLabelProvider.future);
        await ref
            .read(meRepositoryProvider)
            .registerCurrentDevice(
              appVersion: ref.read(appVersionProvider),
              name: name,
              fcmToken: await ref.read(pushServiceProvider).token(),
            );
      }
    } on Object {
      // Offline or rejected: retried at next start; not fatal.
    }
    unawaited(outbox.purgeSent().then((_) {}).catchError((_) {}));
    unawaited(outbox.flush(ref.read(dioProvider)).catchError((_) {}));
  }

  // Send queued writes whenever the app comes back to the front.
  final lifecycle = AppLifecycleListener(
    onResume: () {
      if (ref.read(sessionControllerProvider).status ==
          SessionStatus.authenticated) {
        unawaited(
          ref
              .read(outboxRepositoryProvider)
              .flush(ref.read(dioProvider))
              .catchError((_) {}),
        );
      }
    },
  );

  ref
    ..onDispose(lifecycle.dispose)
    ..listen<Session>(sessionControllerProvider, (prev, s) {
      if (s.status == SessionStatus.authenticated &&
          prev?.status != SessionStatus.authenticated) {
        unawaited(onSignedIn());
      }
      if (s.status == SessionStatus.unauthenticated) {
        registeredFor = '';
        ref.invalidate(meProvider);
      }
    }, fireImmediately: true)
    ..listen(offlineProvider, (prev, next) {
      final online = next.value == false && prev?.value == true;
      if (online &&
          ref.read(sessionControllerProvider).status ==
              SessionStatus.authenticated) {
        unawaited(
          ref
              .read(outboxRepositoryProvider)
              .flush(ref.read(dioProvider))
              .catchError((_) {}),
        );
      }
    });
});
