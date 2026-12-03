import 'dart:convert';
import 'dart:typed_data';

import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/network/dio_client.dart';
import 'package:atol_mobile/core/storage/token_store.dart';
import 'package:atol_mobile/features/auth/data/auth_repository_impl.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

class _Capture implements HttpClientAdapter {
  final requests = <RequestOptions>[];
  final bodies = <Object?>[];

  @override
  Future<ResponseBody> fetch(
    RequestOptions o,
    Stream<Uint8List>? s,
    Future<void>? c,
  ) async {
    requests.add(o);
    bodies.add(o.data);
    final Object json = o.path.contains('otp/request')
        ? {'challengeId': 'c', 'resendAfterSec': 30, 'expiresInSec': 300}
        : {
            'accessToken': 'a',
            'refreshToken': 'r',
            'user': {'name': 'Ramesh'},
          };
    return ResponseBody.fromString(
      jsonEncode({'data': json}),
      200,
      headers: {
        Headers.contentTypeHeader: ['application/json'],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

void main() {
  late _Capture adapter;
  late MemoryTokenStore store;
  late AuthRepositoryImpl repo;

  setUp(() {
    adapter = _Capture();
    store = MemoryTokenStore();
    final dio = createApiDio(
      baseUrl: 'http://api.test/api/v1',
      flavorKey: 'partner',
      appVersion: '1.0.0',
      tokenStore: store,
      languageCode: () => 'en',
      onSessionExpired: () {},
      adapter: adapter,
    );
    repo = AuthRepositoryImpl(
      dio: dio,
      tokenStore: store,
      flavor: Flavor.partner,
      platform: 'ANDROID',
    );
  });

  test('OTP request body matches OtpRequestDto', () async {
    await repo.requestOtp('9876543210');
    final body = adapter.bodies.single! as Map;
    expect(body['mobile'], '9876543210');
    expect(body['purpose'], 'LOGIN');
    expect(body['deviceId'], await store.deviceId());
    expect(body.keys.toSet(), {'mobile', 'purpose', 'deviceId'});
  });

  test(
    'OTP verify body: uppercase platform, flavor separate, deviceId',
    () async {
      final user = await repo.verifyOtp(
        challengeId: '11111111-1111-1111-1111-111111111111',
        code: '000000',
      );
      final body = adapter.bodies.single! as Map;
      expect(body['platform'], 'ANDROID');
      expect(body['appFlavor'], 'partner');
      expect(body['deviceId'], await store.deviceId());
      expect(body['code'], '000000');
      expect(body['challengeId'], isNotEmpty);
      expect(user.name, 'Ramesh');
      expect(store.access, 'a');
      expect(store.refresh, 'r');
    },
  );

  test('staff login body matches LoginDto', () async {
    await repo.login(identifier: 'admin@atol.local', password: 'pw');
    final body = adapter.bodies.single! as Map;
    expect(body['identifier'], 'admin@atol.local');
    expect(body['password'], 'pw');
    expect(body['platform'], 'ANDROID');
    expect(body['appFlavor'], 'partner');
    expect(body['deviceId'], isNotEmpty);
    expect(adapter.requests.single.path, '/auth/login');
  });
}
