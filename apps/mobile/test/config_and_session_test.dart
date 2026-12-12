import 'package:atol_mobile/core/config/app_config_cache.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/network/dio_client.dart';
import 'package:atol_mobile/core/storage/token_store.dart';
import 'package:atol_mobile/features/auth/application/session_controller.dart';
import 'package:atol_mobile/features/auth/domain/auth_repository.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'helpers/fake_api.dart';

void main() {
  group('isVersionAllowed', () {
    test('compares semver and ignores build metadata', () {
      expect(isVersionAllowed('1.2.3', '1.2.3'), isTrue);
      expect(isVersionAllowed('1.2.4+7', '1.2.3'), isTrue);
      expect(isVersionAllowed('1.2.2', '1.2.3'), isFalse);
      expect(isVersionAllowed('0.9.0', '1.0.0'), isFalse);
      expect(isVersionAllowed('10.0.0', '9.9.9'), isTrue);
    });

    test('0.0.0 and missing minimum disable the gate', () {
      expect(isVersionAllowed('0.0.1', '0.0.0'), isTrue);
      expect(isVersionAllowed('0.0.1', null), isTrue);
      expect(isVersionAllowed('0.0.1', 'garbage'), isTrue);
    });

    test('unreadable app version is too old', () {
      expect(isVersionAllowed(null, '1.0.0'), isFalse);
      expect(isVersionAllowed('abc', '1.0.0'), isFalse);
    });
  });

  test(
    'config cache keeps min version and drops user data on logout',
    () async {
      SharedPreferences.setMockInitialValues({});
      final c = AppConfigCache(await SharedPreferences.getInstance());
      await c.saveMinVersion('1.4.0');
      await c.saveMeJson('{"id":"u"}');
      await c.clearUserData();
      expect(c.meJson(), isNull);
      expect(c.minVersion(), '1.4.0');
    },
  );

  group('remote logout (ATOL-211)', () {
    test('401 DEVICE_REVOKED clears tokens and reports the reason', () async {
      var revoked = 0;
      var expired = 0;
      final adapter = FakeAdapter(
        (_) => jsonResponse(401, {'code': 'DEVICE_REVOKED', 'status': 401}),
      );
      final store = MemoryTokenStore()
        ..access = 'a'
        ..refresh = 'r';
      final dio = createApiDio(
        baseUrl: 'http://api.test',
        flavorKey: 'team',
        appVersion: '1.0.0',
        tokenStore: store,
        languageCode: () => 'en',
        onSessionExpired: () => expired++,
        onDeviceRevoked: () => revoked++,
        adapter: adapter,
      );
      await expectLater(dio.get<dynamic>('/me'), throwsA(isA<DioException>()));
      expect(revoked, 1);
      expect(expired, 0);
      expect(store.refresh, isNull);
      expect(adapter.requests, hasLength(1), reason: 'no refresh attempt');
    });

    test(
      '403 PASSWORD_CHANGE_REQUIRED keeps the tokens and tells the app',
      () async {
        var must = 0;
        var expired = 0;
        final adapter = FakeAdapter(
          (_) => jsonResponse(403, {
            'code': 'PASSWORD_CHANGE_REQUIRED',
            'status': 403,
          }),
        );
        final store = MemoryTokenStore()
          ..access = 'a'
          ..refresh = 'r';
        final dio = createApiDio(
          baseUrl: 'http://api.test',
          flavorKey: 'team',
          appVersion: '1.0.0',
          tokenStore: store,
          languageCode: () => 'en',
          onSessionExpired: () => expired++,
          onPasswordChangeRequired: () => must++,
          adapter: adapter,
        );
        await expectLater(
          dio.get<dynamic>('/tasks'),
          throwsA(isA<DioException>()),
        );
        expect(must, 1);
        expect(expired, 0);
        expect(store.refresh, 'r');
        expect(adapter.requests, hasLength(1), reason: 'no refresh attempt');
      },
    );

    test('session controller keeps the notice for the login screen', () async {
      SharedPreferences.setMockInitialValues({});
      final prefs = await SharedPreferences.getInstance();
      final db = AppDatabase.memory();
      final c = ProviderContainer(
        overrides: [
          databaseProvider.overrideWithValue(db),
          sharedPreferencesProvider.overrideWithValue(prefs),
          tokenStoreProvider.overrideWithValue(MemoryTokenStore()),
        ],
      );
      addTearDown(c.dispose);
      addTearDown(db.close);
      await Future<void>.delayed(Duration.zero);
      c.read(sessionControllerProvider.notifier).deviceRevoked();
      // Let the background wipe of local data finish before the db closes.
      await Future<void>.delayed(const Duration(milliseconds: 50));
      final s = c.read(sessionControllerProvider);
      expect(s.status, SessionStatus.unauthenticated);
      expect(s.notice, SessionNotice.deviceRevoked);
      c
          .read(sessionControllerProvider.notifier)
          .signedIn(const AuthUser(name: 'A'));
      expect(c.read(sessionControllerProvider).notice, SessionNotice.none);
    });
  });

  test('426 passes X-Min-App-Version to the callback', () async {
    String? seen;
    final dio = createApiDio(
      baseUrl: 'http://api.test',
      flavorKey: 'team',
      appVersion: '0.1.0',
      tokenStore: MemoryTokenStore(),
      languageCode: () => 'en',
      onSessionExpired: () {},
      onUpgradeRequired: (m) => seen = m,
      adapter: FakeAdapter(
        (_) => jsonResponse(
          426,
          {'code': 'APP_UPGRADE_REQUIRED'},
          headers: {
            'x-min-app-version': ['1.5.0'],
          },
        ),
      ),
    );
    await expectLater(dio.get<dynamic>('/x'), throwsA(isA<DioException>()));
    expect(seen, '1.5.0');
  });
}
