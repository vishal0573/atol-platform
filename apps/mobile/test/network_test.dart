import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:atol_mobile/core/errors/error_codes.dart';
import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/network/dio_client.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/storage/token_store.dart';
import 'package:atol_mobile/features/auth/application/session_controller.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

typedef Handler = FutureOr<ResponseBody> Function(RequestOptions o);

class _Adapter implements HttpClientAdapter {
  _Adapter(this.handler);
  final Handler handler;
  final requests = <RequestOptions>[];

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    requests.add(options);
    return handler(options);
  }

  @override
  void close({bool force = false}) {}
}

ResponseBody _json(int status, Object body) => ResponseBody.fromString(
  jsonEncode(body),
  status,
  headers: {
    Headers.contentTypeHeader: ['application/json'],
  },
);

Dio _dio(
  _Adapter a,
  MemoryTokenStore store, {
  void Function()? onExpired,
  void Function(String? min)? onUpgrade,
}) => createApiDio(
  baseUrl: 'http://api.test',
  flavorKey: 'partner',
  appVersion: '1.2.3',
  tokenStore: store,
  languageCode: () => 'hi',
  onSessionExpired: onExpired ?? () {},
  onUpgradeRequired: onUpgrade,
  adapter: a,
);

Future<Failure> _failureOf(Future<Object?> f) async {
  try {
    await f;
  } on DioException catch (e) {
    return failureFrom(e);
  }
  fail('expected failure');
}

void main() {
  test(
    'adds version/flavor/device/language headers and idempotency key on writes',
    () async {
      final a = _Adapter((_) => _json(200, {'ok': true}));
      final store = MemoryTokenStore()..access = 'AT';
      final dio = _dio(a, store);
      await dio.get<dynamic>('/ping');
      await dio.post<dynamic>('/quotes', data: {'a': 1});
      final get = a.requests[0].headers;
      expect(get['X-App-Version'], '1.2.3');
      expect(get['X-App-Flavor'], 'partner');
      expect(get['Accept-Language'], 'hi');
      expect(get['X-Device-Id'], isNotNull);
      expect(get['Authorization'], 'Bearer AT');
      expect(get.containsKey('Idempotency-Key'), isFalse);
      final post = a.requests[1].headers;
      expect(post['Idempotency-Key'], isNotNull);
    },
  );

  test('keeps a caller supplied Idempotency-Key', () async {
    final a = _Adapter((_) => _json(200, {}));
    final dio = _dio(a, MemoryTokenStore());
    await dio.post<dynamic>(
      '/x',
      options: Options(headers: {'Idempotency-Key': 'fixed'}),
    );
    expect(a.requests.single.headers['Idempotency-Key'], 'fixed');
  });

  test(
    'refreshes once for concurrent 401s and replays every request',
    () async {
      var refreshCalls = 0;
      final a = _Adapter((o) async {
        if (o.path.endsWith('/auth/refresh')) {
          refreshCalls++;
          final b = o.data as Map;
          expect(b['refreshToken'], 'R1');
          expect(b['deviceId'], isNotEmpty);
          expect(b.keys.toSet(), {'refreshToken', 'deviceId'});
          await Future<void>.delayed(const Duration(milliseconds: 20));
          return _json(200, {
            'data': {'accessToken': 'NEW', 'refreshToken': 'R2'},
          });
        }
        if (o.headers['Authorization'] == 'Bearer NEW') {
          return _json(200, {'path': o.path});
        }
        return _json(401, {
          'code': 'TOKEN_EXPIRED',
          'status': 401,
          'type': 't',
          'title': 't',
        });
      });
      final store = MemoryTokenStore()
        ..access = 'OLD'
        ..refresh = 'R1';
      final dio = _dio(a, store);
      final results = await Future.wait([
        dio.get<dynamic>('/a'),
        dio.get<dynamic>('/b'),
        dio.get<dynamic>('/c'),
      ]);
      expect(results.map((r) => r.statusCode), everyElement(200));
      expect(refreshCalls, 1);
      expect(store.access, 'NEW');
      expect(store.refresh, 'R2');
    },
  );

  test('a rejected refresh clears the session once', () async {
    var expired = 0;
    final a = _Adapter((o) {
      if (o.path.endsWith('/auth/refresh')) {
        return _json(401, {'code': 'REFRESH_REUSED', 'status': 401});
      }
      return _json(401, {'code': 'TOKEN_EXPIRED', 'status': 401});
    });
    final store = MemoryTokenStore()
      ..access = 'OLD'
      ..refresh = 'R1';
    final dio = _dio(a, store, onExpired: () => expired++);
    final f = await _failureOf(dio.get<dynamic>('/a'));
    expect(f, isA<UnauthorizedFailure>());
    expect(expired, 1);
    expect(store.refresh, isNull);
  });

  group('error mapping', () {
    Future<Failure> call(int status, Map<String, Object?> body) {
      final a = _Adapter((_) => _json(status, body));
      return _failureOf(_dio(a, MemoryTokenStore()).get<dynamic>('/x'));
    }

    test('422 with errors[] -> ValidationFailure with field errors', () async {
      final f = await call(422, {
        'code': 'VALIDATION_FAILED',
        'requestId': 'rq1',
        'errors': [
          {
            'field': 'mobile',
            'code': 'PATTERN',
            'message': 'bad',
            'params': <String, Object?>{},
          },
        ],
      });
      expect(f, isA<ValidationFailure>());
      final v = f as ValidationFailure;
      expect(v.forField('mobile')?.code, 'PATTERN');
      expect(v.requestId, 'rq1');
    });

    test('401 / 403 / 500 / 409', () async {
      expect(
        await call(401, {'code': 'OTP_INVALID'}),
        isA<UnauthorizedFailure>(),
      );
      expect(await call(403, {'code': 'FORBIDDEN'}), isA<ForbiddenFailure>());
      expect(
        await call(500, {'code': 'INTERNAL_ERROR'}),
        isA<ServerFailure>(),
      );
      final c = await call(409, {'code': 'VERSION_CONFLICT'});
      expect(c, isA<ClientFailure>());
      expect(c.code, ErrorCodes.versionConflict);
    });

    test('426 -> UpgradeRequiredFailure and notifies the app', () async {
      var upgrade = 0;
      final a = _Adapter((_) => _json(426, {'code': 'APP_UPGRADE_REQUIRED'}));
      final dio = _dio(a, MemoryTokenStore(), onUpgrade: (_) => upgrade++);
      final f = await _failureOf(dio.get<dynamic>('/x'));
      expect(f, isA<UpgradeRequiredFailure>());
      expect(upgrade, 1);
    });

    test('transport errors -> NetworkFailure', () async {
      final a = _Adapter(
        (o) => throw DioException.connectionError(
          requestOptions: o,
          reason: 'offline',
        ),
      );
      final f = await _failureOf(
        _dio(a, MemoryTokenStore()).get<dynamic>('/x'),
      );
      expect(f, isA<NetworkFailure>());
    });
  });

  group('auth redirect', () {
    test('unauthenticated users go to login and keep the deep link', () {
      expect(
        authRedirect(
          status: SessionStatus.unauthenticated,
          location: Uri.parse('/quote/42'),
        ),
        '/login?from=%2Fquote%2F42',
      );
    });

    test('after login, returns to the deep link or home', () {
      expect(
        authRedirect(
          status: SessionStatus.authenticated,
          location: Uri.parse('/login?from=%2Fquote%2F42'),
        ),
        '/quote/42',
      );
      expect(
        authRedirect(
          status: SessionStatus.authenticated,
          location: Uri.parse('/login'),
        ),
        '/home',
      );
      expect(
        authRedirect(
          status: SessionStatus.authenticated,
          location: Uri.parse('/login?from=//evil.com'),
        ),
        '/home',
      );
    });

    test('login screen is reachable when signed out; splash while unknown', () {
      expect(
        authRedirect(
          status: SessionStatus.unauthenticated,
          location: Uri.parse('/login'),
        ),
        isNull,
      );
      expect(
        authRedirect(
          status: SessionStatus.unknown,
          location: Uri.parse('/home'),
        ),
        startsWith('/splash'),
      );
    });
  });
}
