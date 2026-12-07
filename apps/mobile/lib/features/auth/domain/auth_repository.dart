import 'package:flutter/foundation.dart';

/// Result of `POST /auth/otp/request`.
@immutable
class OtpChallenge {
  const OtpChallenge({
    required this.challengeId,
    required this.resendAfterSec,
    required this.expiresInSec,
  });

  final String challengeId;
  final int resendAfterSec;
  final int expiresInSec;
}

/// Signed-in user as far as the foundation needs it.
@immutable
class AuthUser {
  const AuthUser({required this.name, this.mustChangePassword = false});

  final String name;

  /// An administrator reset the password: only the change-password screen
  /// may be shown until it is replaced.
  final bool mustChangePassword;
}

/// All methods throw a `Failure` (core/errors) on error.
abstract class AuthRepository {
  /// Partner: asks the API to send an OTP to [mobile] (10 digits).
  Future<OtpChallenge> requestOtp(String mobile);

  /// Partner: verifies the OTP and stores the tokens.
  Future<AuthUser> verifyOtp({
    required String challengeId,
    required String code,
  });

  /// Team and management: password login; stores the tokens.
  Future<AuthUser> login({
    required String identifier,
    required String password,
  });

  /// Best-effort server logout; always clears local tokens.
  Future<void> logout();
}
