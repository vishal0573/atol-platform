import 'package:atol_mobile/core/data/api_support.dart';
import 'package:atol_mobile/features/auth/domain/auth_repository.dart';
import 'package:dio/dio.dart';

/// Staff "Forgot password" (decision D-86): an OTP goes to the registered
/// mobile, then OTP + new password end every session. Throws `Failure`.
class PasswordResetRepository {
  PasswordResetRepository({required this.dio});

  final Dio dio;

  /// `POST /auth/password/forgot`. Always answers like success, so the
  /// screen never says whether the account exists.
  Future<OtpChallenge> requestCode(String identifier) => guardApi(() async {
    final res = await dio.post<dynamic>(
      '/auth/password/forgot',
      data: {'identifier': identifier.trim()},
    );
    final d = asJsonMap(res.data);
    return OtpChallenge(
      challengeId: asString(d['challengeId']) ?? '',
      resendAfterSec: (d['resendAfterSec'] as num?)?.toInt() ?? 30,
      expiresInSec: (d['expiresInSec'] as num?)?.toInt() ?? 300,
    );
  });

  /// `POST /auth/password/reset` (204).
  Future<void> reset({
    required String identifier,
    required String code,
    required String newPassword,
  }) => guardApi(
    () => dio.post<dynamic>(
      '/auth/password/reset',
      data: {
        'identifier': identifier.trim(),
        'code': code,
        'newPassword': newPassword,
      },
    ),
  );
}
