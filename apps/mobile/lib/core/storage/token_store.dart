import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:uuid/uuid.dart';

/// Persists tokens, the device id and the display name.
/// Production uses Keystore/Keychain via flutter_secure_storage.
abstract class TokenStore {
  Future<String?> readAccessToken();
  Future<String?> readRefreshToken();
  Future<String?> readUserName();
  Future<void> saveSession({
    required String accessToken,
    required String refreshToken,
    String? userName,
  });
  Future<void> saveTokens({
    required String accessToken,
    required String refreshToken,
  });

  /// Clears tokens and the user name; the device id survives logout.
  Future<void> clear();

  /// Stable per-install UUID sent as `X-Device-Id`.
  Future<String> deviceId();
}

class SecureTokenStore implements TokenStore {
  SecureTokenStore([FlutterSecureStorage? storage])
    : _s = storage ?? const FlutterSecureStorage();

  final FlutterSecureStorage _s;
  static const _access = 'access_token';
  static const _refresh = 'refresh_token';
  static const _name = 'user_name';
  static const _device = 'device_id';

  @override
  Future<String?> readAccessToken() => _s.read(key: _access);

  @override
  Future<String?> readRefreshToken() => _s.read(key: _refresh);

  @override
  Future<String?> readUserName() => _s.read(key: _name);

  @override
  Future<void> saveSession({
    required String accessToken,
    required String refreshToken,
    String? userName,
  }) async {
    await saveTokens(accessToken: accessToken, refreshToken: refreshToken);
    if (userName != null) await _s.write(key: _name, value: userName);
  }

  @override
  Future<void> saveTokens({
    required String accessToken,
    required String refreshToken,
  }) async {
    await _s.write(key: _access, value: accessToken);
    await _s.write(key: _refresh, value: refreshToken);
  }

  @override
  Future<void> clear() async {
    await _s.delete(key: _access);
    await _s.delete(key: _refresh);
    await _s.delete(key: _name);
  }

  @override
  Future<String> deviceId() async {
    final existing = await _s.read(key: _device);
    if (existing != null) return existing;
    final id = const Uuid().v4();
    await _s.write(key: _device, value: id);
    return id;
  }
}

/// In-memory store for tests.
class MemoryTokenStore implements TokenStore {
  String? access;
  String? refresh;
  String? name;
  String? _device;

  @override
  Future<String?> readAccessToken() async => access;

  @override
  Future<String?> readRefreshToken() async => refresh;

  @override
  Future<String?> readUserName() async => name;

  @override
  Future<void> saveSession({
    required String accessToken,
    required String refreshToken,
    String? userName,
  }) async {
    access = accessToken;
    refresh = refreshToken;
    name = userName ?? name;
  }

  @override
  Future<void> saveTokens({
    required String accessToken,
    required String refreshToken,
  }) async {
    access = accessToken;
    refresh = refreshToken;
  }

  @override
  Future<void> clear() async {
    access = null;
    refresh = null;
    name = null;
  }

  @override
  Future<String> deviceId() async => _device ??= const Uuid().v4();
}
