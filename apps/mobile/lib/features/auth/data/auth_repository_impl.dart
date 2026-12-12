import 'dart:io' show Platform;

import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/storage/token_store.dart';
import 'package:atol_mobile/features/auth/domain/auth_repository.dart';
import 'package:dio/dio.dart';

class AuthRepositoryImpl implements AuthRepository {
  AuthRepositoryImpl({
    required this.dio,
    required this.tokenStore,
    required this.flavor,
    String? platform,
  }) : _platformOverride = platform;

  final Dio dio;
  final TokenStore tokenStore;
  final Flavor flavor;

  final String? _platformOverride;

  /// API enum: ANDROID | IOS | WINDOWS | WEB (uppercase OS family).
  String get _platform =>
      _platformOverride ?? (Platform.isIOS ? 'IOS' : 'ANDROID');

  /// API wraps payloads as `{ data: ... }`; accept both shapes.
  Map<String, dynamic> _data(Response<Map<String, dynamic>> r) {
    final body = r.data ?? const {};
    return (body['data'] as Map?)?.cast<String, dynamic>() ?? body;
  }

  Future<T> _guard<T>(Future<T> Function() call) async {
    try {
      return await call();
    } on DioException catch (e) {
      throw failureFrom(e);
    }
  }

  @override
  Future<OtpChallenge> requestOtp(String mobile) => _guard(() async {
    final res = await dio.post<Map<String, dynamic>>(
      '/auth/otp/request',
      data: {
        'mobile': mobile, // 10 digits; the API parses with region IN
        'purpose': 'LOGIN',
        'deviceId': await tokenStore.deviceId(),
      },
    );
    final d = _data(res);
    return OtpChallenge(
      challengeId: d['challengeId'] as String,
      resendAfterSec: (d['resendAfterSec'] as num?)?.toInt() ?? 30,
      expiresInSec: (d['expiresInSec'] as num?)?.toInt() ?? 300,
    );
  });

  @override
  Future<AuthUser> verifyOtp({
    required String challengeId,
    required String code,
  }) => _guard(() async {
    final res = await dio.post<Map<String, dynamic>>(
      '/auth/otp/verify',
      data: {
        'challengeId': challengeId,
        'code': code,
        'deviceId': await tokenStore.deviceId(),
        'platform': _platform,
        'appFlavor': flavor.key,
      },
    );
    return await _store(_data(res));
  });

  @override
  Future<AuthUser> login({
    required String identifier,
    required String password,
  }) => _guard(() async {
    final res = await dio.post<Map<String, dynamic>>(
      '/auth/login',
      data: {
        'identifier': identifier,
        'password': password,
        'deviceId': await tokenStore.deviceId(),
        'platform': _platform,
        'appFlavor': flavor.key,
      },
    );
    return await _store(_data(res));
  });

  Future<AuthUser> _store(Map<String, dynamic> d) async {
    final user = (d['user'] as Map?)?.cast<String, dynamic>() ?? const {};
    final name =
        (user['name'] ?? user['fullName'] ?? user['displayName'] ?? '')
            as String;
    await tokenStore.saveSession(
      accessToken: d['accessToken'] as String,
      refreshToken: d['refreshToken'] as String,
      userName: name,
    );
    return AuthUser(
      name: name,
      mustChangePassword: user['mustChangePassword'] == true,
    );
  }

  @override
  Future<void> logout() async {
    try {
      final refresh = await tokenStore.readRefreshToken();
      await dio.post<void>('/auth/logout', data: {'refreshToken': refresh});
    } on Object {
      // Offline logout is fine: local tokens are cleared below.
    }
    await tokenStore.clear();
  }
}
