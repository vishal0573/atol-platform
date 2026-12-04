import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Saved choice "unlock with fingerprint or face" and the biometric
/// signature it was made with. Kept in Keychain / Keystore next to the
/// tokens; it holds no secret.
abstract class BiometricStore {
  Future<bool> readEnabled();
  Future<String?> readSignature();
  Future<void> save({required bool enabled, String? signature});
}

class SecureBiometricStore implements BiometricStore {
  SecureBiometricStore([FlutterSecureStorage? storage])
    : _s = storage ?? const FlutterSecureStorage();

  final FlutterSecureStorage _s;
  static const _enabled = 'bio_enabled';
  static const _signature = 'bio_signature';

  @override
  Future<bool> readEnabled() async => await _s.read(key: _enabled) == '1';

  @override
  Future<String?> readSignature() => _s.read(key: _signature);

  @override
  Future<void> save({required bool enabled, String? signature}) async {
    if (enabled) {
      await _s.write(key: _enabled, value: '1');
      await _s.write(key: _signature, value: signature ?? '');
    } else {
      await _s.delete(key: _enabled);
      await _s.delete(key: _signature);
    }
  }
}

/// In-memory store for tests.
class MemoryBiometricStore implements BiometricStore {
  bool enabled = false;
  String? signature;

  @override
  Future<bool> readEnabled() async => enabled;

  @override
  Future<String?> readSignature() async => signature;

  @override
  Future<void> save({required bool enabled, String? signature}) async {
    this.enabled = enabled;
    this.signature = enabled ? signature : null;
  }
}
