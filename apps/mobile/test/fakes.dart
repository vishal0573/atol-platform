import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/features/auth/domain/auth_repository.dart';

/// Scriptable [AuthRepository] for widget tests.
class FakeAuthRepository implements AuthRepository {
  int requestOtpCalls = 0;
  int verifyCalls = 0;
  int loginCalls = 0;
  Failure? verifyFailure;
  String? lastMobile;
  String? lastCode;

  @override
  Future<OtpChallenge> requestOtp(String mobile) async {
    requestOtpCalls++;
    lastMobile = mobile;
    return const OtpChallenge(
      challengeId: 'c1',
      resendAfterSec: 30,
      expiresInSec: 300,
    );
  }

  @override
  Future<AuthUser> verifyOtp({
    required String challengeId,
    required String code,
  }) async {
    verifyCalls++;
    lastCode = code;
    if (verifyFailure != null) throw verifyFailure!;
    return const AuthUser(name: 'Test');
  }

  @override
  Future<AuthUser> login({
    required String identifier,
    required String password,
  }) async {
    loginCalls++;
    return const AuthUser(name: 'Test');
  }

  @override
  Future<void> logout() async {}
}
