import 'package:atol_mobile/core/storage/token_store.dart';
import 'package:dio/dio.dart';
import 'package:uuid/uuid.dart';

/// Adds `X-App-Version`, `X-App-Flavor`, `X-Device-Id`, `Accept-Language`
/// and, on writes, an `Idempotency-Key` (unless the caller set one, as the
/// outbox does so replays reuse the same key).
class AppHeadersInterceptor extends Interceptor {
  AppHeadersInterceptor({
    required this.flavorKey,
    required this.appVersion,
    required this.tokenStore,
    required this.languageCode,
  });

  final String flavorKey;
  final String appVersion;
  final TokenStore tokenStore;
  final String Function() languageCode;

  static const _writes = {'POST', 'PUT', 'PATCH', 'DELETE'};
  static const idempotencyHeader = 'Idempotency-Key';

  @override
  Future<void> onRequest(
    RequestOptions options,
    RequestInterceptorHandler handler,
  ) async {
    final h = options.headers
      ..['X-App-Version'] = appVersion
      ..['X-App-Flavor'] = flavorKey
      ..['X-Device-Id'] = await tokenStore.deviceId()
      ..['Accept-Language'] = languageCode();
    if (_writes.contains(options.method.toUpperCase()) &&
        !h.keys.any((k) => k.toLowerCase() == 'idempotency-key')) {
      h[idempotencyHeader] = const Uuid().v4();
    }
    handler.next(options);
  }
}
