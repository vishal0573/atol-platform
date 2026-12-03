import 'dart:async';

import 'package:atol_mobile/core/errors/error_codes.dart';
import 'package:atol_mobile/core/storage/token_store.dart';
import 'package:dio/dio.dart';

/// Performs `POST /auth/refresh` with a bare Dio, so concurrent 401s share
/// one in-flight refresh (single-flight).
class TokenRefresher {
  TokenRefresher({
    required this.tokenStore,
    required Dio bareDio,
    required this.onSessionExpired,
  }) : _dio = bareDio;

  final TokenStore tokenStore;
  final Dio _dio;
  final void Function() onSessionExpired;
  Future<bool>? _inFlight;

  /// Number of refresh calls actually sent (for tests).
  int refreshCalls = 0;

  /// Returns true when a new token pair was stored.
  Future<bool> refresh() => _inFlight ??= _doRefresh().whenComplete(() {
    _inFlight = null;
  });

  Future<bool> _doRefresh() async {
    final refreshToken = await tokenStore.readRefreshToken();
    if (refreshToken == null) {
      onSessionExpired();
      return false;
    }
    refreshCalls++;
    try {
      final res = await _dio.post<Map<String, dynamic>>(
        '/auth/refresh',
        data: {
          'refreshToken': refreshToken,
          'deviceId': await tokenStore.deviceId(),
        },
      );
      final body = res.data ?? const {};
      final data = (body['data'] as Map?)?.cast<String, dynamic>() ?? body;
      await tokenStore.saveTokens(
        accessToken: data['accessToken'] as String,
        refreshToken: data['refreshToken'] as String,
      );
      return true;
    } on DioException catch (e) {
      final status = e.response?.statusCode;
      // Network trouble must not log the user out; a rejected token must.
      if (status == 401 || status == 403) {
        await tokenStore.clear();
        onSessionExpired();
      }
      return false;
    }
  }
}

/// Attaches the bearer token; on 401 refreshes once and replays the request.
class AuthInterceptor extends Interceptor {
  AuthInterceptor({
    required this.dio,
    required this.tokenStore,
    required this.refresher,
  });

  final Dio dio;
  final TokenStore tokenStore;
  final TokenRefresher refresher;

  static const _retriedKey = 'auth_retried';
  static const _noAuthPaths = ['/auth/login', '/auth/otp', '/auth/refresh'];

  bool _isAuthEndpoint(String path) => _noAuthPaths.any(path.contains);

  @override
  Future<void> onRequest(
    RequestOptions options,
    RequestInterceptorHandler handler,
  ) async {
    if (!_isAuthEndpoint(options.path)) {
      final token = await tokenStore.readAccessToken();
      if (token != null) options.headers['Authorization'] = 'Bearer $token';
    }
    handler.next(options);
  }

  @override
  Future<void> onError(
    DioException err,
    ErrorInterceptorHandler handler,
  ) async {
    final req = err.requestOptions;
    final code = (err.response?.data is Map)
        ? (err.response!.data as Map)['code'] as String?
        : null;
    final refreshable =
        code == null ||
        code == ErrorCodes.tokenExpired ||
        code == ErrorCodes.unauthenticated;
    if (err.response?.statusCode != 401 ||
        !refreshable ||
        req.extra[_retriedKey] == true ||
        _isAuthEndpoint(req.path)) {
      return handler.next(err);
    }
    final ok = await refresher.refresh();
    if (!ok) return handler.next(err);
    try {
      final token = await tokenStore.readAccessToken();
      final retry = req
        ..extra[_retriedKey] = true
        ..headers['Authorization'] = 'Bearer $token';
      handler.resolve(await dio.fetch<dynamic>(retry));
    } on DioException catch (e) {
      handler.next(e);
    }
  }
}
