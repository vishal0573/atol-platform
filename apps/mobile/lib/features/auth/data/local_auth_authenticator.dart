import 'package:atol_mobile/features/auth/domain/biometric_authenticator.dart';
import 'package:local_auth/local_auth.dart';

/// [BiometricAuthenticator] over the `local_auth` package.
class LocalAuthAuthenticator implements BiometricAuthenticator {
  LocalAuthAuthenticator([LocalAuthentication? auth])
    : _auth = auth ?? LocalAuthentication();

  final LocalAuthentication _auth;

  @override
  Future<bool> isAvailable() async {
    try {
      if (!await _auth.isDeviceSupported()) return false;
      return (await _auth.getAvailableBiometrics()).isNotEmpty;
    } on Object {
      return false;
    }
  }

  @override
  Future<String> signature() async {
    try {
      final kinds =
          (await _auth.getAvailableBiometrics()).map((b) => b.name).toList()
            ..sort();
      return kinds.join(',');
    } on Object {
      return '';
    }
  }

  @override
  Future<bool> authenticate(String reason) async {
    try {
      return await _auth.authenticate(
        localizedReason: reason,
        biometricOnly: true,
      );
    } on Object {
      return false;
    }
  }
}
