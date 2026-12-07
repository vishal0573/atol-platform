import 'package:atol_mobile/core/network/interceptors/app_headers_interceptor.dart';
import 'package:atol_mobile/core/network/interceptors/auth_interceptor.dart';
import 'package:atol_mobile/core/network/interceptors/error_interceptor.dart';
import 'package:atol_mobile/core/storage/token_store.dart';
import 'package:dio/dio.dart';

BaseOptions _baseOptions(String baseUrl) => BaseOptions(
  baseUrl: baseUrl,
  connectTimeout: const Duration(seconds: 10),
  receiveTimeout: const Duration(seconds: 20),
  headers: {'Accept': 'application/json'},
);

/// Dio without auth: used only for the refresh call.
Dio createBareDio({
  required String baseUrl,
  required AppHeadersInterceptor headers,
  HttpClientAdapter? adapter,
}) {
  final dio = Dio(_baseOptions(baseUrl));
  if (adapter != null) dio.httpClientAdapter = adapter;
  dio.interceptors.add(headers);
  return dio;
}

/// The app Dio. Interceptor order: headers, auth (+refresh), error mapping.
/// Errors surface as `DioException.error is Failure`.
Dio createApiDio({
  required String baseUrl,
  required String flavorKey,
  required String appVersion,
  required TokenStore tokenStore,
  required String Function() languageCode,
  required void Function() onSessionExpired,
  void Function(String? minVersion)? onUpgradeRequired,
  void Function()? onDeviceRevoked,
  void Function()? onPasswordChangeRequired,
  HttpClientAdapter? adapter,
}) {
  final headers = AppHeadersInterceptor(
    flavorKey: flavorKey,
    appVersion: appVersion,
    tokenStore: tokenStore,
    languageCode: languageCode,
  );
  final dio = Dio(_baseOptions(baseUrl));
  if (adapter != null) dio.httpClientAdapter = adapter;
  final refresher = TokenRefresher(
    tokenStore: tokenStore,
    bareDio: createBareDio(
      baseUrl: baseUrl,
      headers: headers,
      adapter: adapter,
    ),
    onSessionExpired: onSessionExpired,
    onDeviceRevoked: onDeviceRevoked,
  );
  dio.interceptors.addAll([
    headers,
    AuthInterceptor(
      dio: dio,
      tokenStore: tokenStore,
      refresher: refresher,
      onSessionExpired: onSessionExpired,
      onDeviceRevoked: onDeviceRevoked,
      onPasswordChangeRequired: onPasswordChangeRequired,
    ),
    ErrorMapperInterceptor(onUpgradeRequired: onUpgradeRequired),
  ]);
  return dio;
}
