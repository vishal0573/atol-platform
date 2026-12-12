import 'dart:convert';

import 'package:atol_mobile/app/error_reporting.dart';
import 'package:atol_mobile/core/config/env.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/storage/token_store.dart';
import 'package:atol_mobile/features/auth/application/session_controller.dart';
import 'package:atol_mobile/features/auth/domain/auth_repository.dart';
import 'package:atol_mobile/features/enquiries/data/enquiry_draft_store.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _FakeAuth implements AuthRepository {
  int logouts = 0;

  @override
  Future<void> logout() async => logouts++;

  @override
  Future<OtpChallenge> requestOtp(String mobile) => throw UnimplementedError();

  @override
  Future<AuthUser> verifyOtp({
    required String challengeId,
    required String code,
  }) => throw UnimplementedError();

  @override
  Future<AuthUser> login({
    required String identifier,
    required String password,
  }) => throw UnimplementedError();
}

String jwtFor(String sub) {
  String part(Map<String, Object> m) =>
      base64Url.encode(utf8.encode(jsonEncode(m))).replaceAll('=', '');
  return '${part({'alg': 'none'})}.${part({'sub': sub})}.sig';
}

void main() {
  late AppDatabase db;
  late ProviderContainer container;
  late MemoryTokenStore tokens;

  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    db = AppDatabase.memory();
    container = ProviderContainer(
      overrides: [
        databaseProvider.overrideWithValue(db),
        sharedPreferencesProvider.overrideWithValue(prefs),
        tokenStoreProvider.overrideWithValue(
          tokens = MemoryTokenStore()
            ..access = 'a'
            ..refresh = 'r',
        ),
        authRepositoryProvider.overrideWithValue(_FakeAuth()),
      ],
    );
    addTearDown(() async {
      container.dispose();
      await db.close();
    });
    container.read(sessionControllerProvider); // starts restore
    await Future<void>.delayed(Duration.zero);
  });

  Future<void> seedUserA() async {
    await container
        .read(outboxRepositoryProvider)
        .enqueue(method: 'post', path: '/quotes', body: {'rate': 1});
    await container.read(jsonCacheProvider).put('quotes:list', {'a': 1});
    await container.read(enquiryDraftStoreProvider).clear();
    await container
        .read(sharedPreferencesProvider)
        .setString(EnquiryDraftStore.key, '{"x":1}');
  }

  test('logout empties outbox, cache and draft; next user sees none', () async {
    await seedUserA();
    expect(await container.read(outboxRepositoryProvider).unsentCount(), 1);

    await container.read(sessionControllerProvider.notifier).logout();

    expect(await container.read(outboxRepositoryProvider).unsentCount(), 0);
    expect(await db.select(db.outbox).get(), isEmpty);
    expect(await db.select(db.jsonCache).get(), isEmpty);
    // A second user reads the same keys and gets nothing.
    expect(await container.read(jsonCacheProvider).get('quotes:list'), isNull);
    expect(
      container
          .read(sharedPreferencesProvider)
          .getString(EnquiryDraftStore.key),
      isNull,
    );
    expect(
      container.read(sessionControllerProvider).status,
      SessionStatus.unauthenticated,
    );
  });

  test('device revoked wipes the local data', () async {
    await seedUserA();
    container.read(sessionControllerProvider.notifier).deviceRevoked();
    await Future<void>.delayed(const Duration(milliseconds: 50));
    expect(await db.select(db.outbox).get(), isEmpty);
    expect(await db.select(db.jsonCache).get(), isEmpty);
  });

  test('session expiry keeps unsent writes, clears cached answers', () async {
    await seedUserA();
    container.read(sessionControllerProvider.notifier).expire();
    await Future<void>.delayed(const Duration(milliseconds: 50));
    expect(await db.select(db.outbox).get(), hasLength(1));
    expect(await db.select(db.jsonCache).get(), isEmpty);
  });

  group('claimDevice', () {
    test('the same person signing in again keeps the queue', () async {
      tokens.access = jwtFor('user-a');
      final session = container.read(sessionControllerProvider.notifier);
      await session.claimDevice();
      await seedUserA();
      session.expire();
      await Future<void>.delayed(const Duration(milliseconds: 50));
      await session.claimDevice();
      expect(await db.select(db.outbox).get(), hasLength(1));
      expect(tokens.owner, 'user-a');
    });

    test('a different person signing in removes the queue first', () async {
      tokens.access = jwtFor('user-a');
      final session = container.read(sessionControllerProvider.notifier);
      await session.claimDevice();
      await seedUserA();
      session.expire();
      await Future<void>.delayed(const Duration(milliseconds: 50));
      tokens.access = jwtFor('user-b');
      await session.claimDevice();
      expect(await db.select(db.outbox).get(), isEmpty);
      expect(
        container
            .read(sharedPreferencesProvider)
            .getString(EnquiryDraftStore.key),
        isNull,
      );
      expect(tokens.owner, 'user-b');
    });

    test('a malformed token changes nothing', () async {
      await seedUserA();
      tokens.access = 'not-a-jwt';
      await container.read(sessionControllerProvider.notifier).claimDevice();
      expect(await db.select(db.outbox).get(), hasLength(1));
      expect(subjectOf('a.b'), isNull);
    });
  });

  test('biometric give-up clears the cache but keeps unsent writes', () async {
    await seedUserA();
    await container
        .read(sessionControllerProvider.notifier)
        .requirePassword(SessionNotice.biometricFailed);
    await Future<void>.delayed(const Duration(milliseconds: 50));
    expect(await db.select(db.jsonCache).get(), isEmpty);
    expect(await db.select(db.outbox).get(), hasLength(1));
  });

  group('startup guards', () {
    test('non-local ENV refuses http://', () {
      expect(
        () => Env.assertSecure(apiBaseUrl: 'http://api.x/v1', env: 'prod'),
        throwsStateError,
      );
      Env.assertSecure(apiBaseUrl: 'https://api.x/v1', env: 'prod');
      Env.assertSecure(apiBaseUrl: 'http://10.0.2.2:3000', env: 'local');
    });

    test('reportError never throws', () {
      reportError(StateError('x'), StackTrace.current);
    });
  });
}
