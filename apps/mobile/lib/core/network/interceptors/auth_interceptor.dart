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
    this.onDeviceRevoked,
  }) : _dio = bareDio;

  final TokenStore tokenStore;
  final Dio _dio;
  final void Function() onSessionExpired;

  /// Called instead of [onSessionExpired] when the server says this device
  /// was logged out remotely (`DEVICE_REVOKED`), so login can say why.
  final void Function()? onDeviceRevoked;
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
        final revoked = _codeOf(e.response?.data) == ErrorCodes.deviceRevoked;
        await tokenStore.clear();
        (revoked ? onDeviceRevoked ?? onSessionExpired : onSessionExpired)();
      }
      return false;
    }
  }
}

String? _codeOf(Object? body) => body is Map ? body['code'] as String? : null;

/// Attaches the bearer token; on 401 refreshes once and replays the request.
class AuthInterceptor extends Interceptor {
  AuthInterceptor({
    required this.dio,
    required this.tokenStore,
    required this.refresher,
    required this.onSessionExpired,
    this.onDeviceRevoked,
    this.onPasswordChangeRequired,
  });

  final Dio dio;
  final TokenStore tokenStore;
  final TokenRefresher refresher;
  final void Function() onSessionExpired;
  final void Function()? onDeviceRevoked;

  /// A temporary password is still in force (403 `PASSWORD_CHANGE_REQUIRED`).
  final void Function()? onPasswordChangeRequired;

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
    final code = _codeOf(err.response?.data);
    // Remote logout (ATOL-211): the next request after another device ended
    // this session clears the tokens and sends the user to login with a notice.
    if (err.response?.statusCode == 401 &&
        code == ErrorCodes.deviceRevoked &&
        !_isAuthEndpoint(req.path)) {
      await tokenStore.clear();
      (onDeviceRevoked ?? onSessionExpired)();
      return handler.next(err);
    }
    if (err.response?.statusCode == 403 &&
        code == ErrorCodes.passwordChangeRequired) {
      onPasswordChangeRequired?.call();
      return handler.next(err);
    }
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
