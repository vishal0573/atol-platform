/// What the biometric unlock needs from the phone. Behind an interface so
/// the lock rules are tested without a sensor (`local_auth` implements it).
abstract class BiometricAuthenticator {
  /// True when the phone has a sensor with at least one enrolled
  /// fingerprint or face.
  Future<bool> isAvailable();

  /// A stable text for the biometrics enrolled now (the set of kinds). When
  /// it differs from the saved one the biometric set changed, so the
  /// password is asked once.
  Future<String> signature();

  /// Asks the phone to verify the person. False when they cancelled or the
  /// check failed; never throws.
  Future<bool> authenticate(String reason);
}
