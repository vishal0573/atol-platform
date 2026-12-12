/// Compile-time values from `--dart-define-from-file=env/<flavor>.local.json`.
abstract final class Env {
  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://10.0.2.2:3000/api/v1',
  );
  static const String env = String.fromEnvironment(
    'ENV',
    defaultValue: 'local',
  );

  /// Throws when a non-local [env] points at a plain `http://` API: tokens
  /// and business data must never travel unencrypted outside local dev.
  static void assertSecure({String? apiBaseUrl, String? env}) {
    final url = apiBaseUrl ?? Env.apiBaseUrl;
    final name = env ?? Env.env;
    if (name != 'local' && !url.toLowerCase().startsWith('https://')) {
      throw StateError(
        'API_BASE_URL must use https:// when ENV is "$name" (got "$url").',
      );
    }
  }
}
