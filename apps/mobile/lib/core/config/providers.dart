import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/db/outbox_repository.dart';
import 'package:atol_mobile/core/network/dio_client.dart';
import 'package:atol_mobile/core/storage/token_store.dart';
import 'package:atol_mobile/features/auth/application/session_controller.dart';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Overridden in `bootstrap` (and in tests).
final flavorConfigProvider = Provider<FlavorConfig>(
  (ref) => throw UnimplementedError('flavorConfigProvider not overridden'),
);

final sharedPreferencesProvider = Provider<SharedPreferences>(
  (ref) => throw UnimplementedError('sharedPreferencesProvider not overridden'),
);

final appVersionProvider = Provider<String>((ref) => '0.0.0');

final tokenStoreProvider = Provider<TokenStore>((ref) => SecureTokenStore());

final databaseProvider = Provider<AppDatabase>((ref) {
  final db = AppDatabase.open();
  ref.onDispose(db.close);
  return db;
});

final outboxRepositoryProvider = Provider<OutboxRepository>(
  (ref) => OutboxRepository(ref.watch(databaseProvider)),
);

/// True after the API answered 426: the app shows the update screen.
class UpgradeRequiredNotifier extends Notifier<bool> {
  @override
  bool build() => false;

  void mark() => state = true;
}

final upgradeRequiredProvider = NotifierProvider<UpgradeRequiredNotifier, bool>(
  UpgradeRequiredNotifier.new,
);

final dioProvider = Provider<Dio>((ref) {
  final config = ref.watch(flavorConfigProvider);
  return createApiDio(
    baseUrl: config.apiBaseUrl,
    flavorKey: config.flavor.key,
    appVersion: ref.watch(appVersionProvider),
    tokenStore: ref.watch(tokenStoreProvider),
    languageCode: () =>
        ref.read(sharedPreferencesProvider).getString('language') ??
        config.flavor.defaultLanguage,
    onSessionExpired: () =>
        ref.read(sessionControllerProvider.notifier).expire(),
    onUpgradeRequired: () => ref.read(upgradeRequiredProvider.notifier).mark(),
  );
});

/// True when there is no network connection.
final offlineProvider = StreamProvider<bool>((ref) async* {
  final c = Connectivity();
  bool off(List<ConnectivityResult> r) =>
      r.isEmpty || r.every((e) => e == ConnectivityResult.none);
  yield off(await c.checkConnectivity());
  yield* c.onConnectivityChanged.map(off);
});
