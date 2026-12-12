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

  /// Sentry DSN (public, not a secret). Empty switches crash reporting off.
  static const String sentryDsn = String.fromEnvironment('SENTRY_DSN');

  /// Website origin for links such as the privacy policy. Empty means "use
  /// the origin of [apiBaseUrl]" (see [webBaseUrl]).
  static const String _webBaseUrl = String.fromEnvironment('WEB_BASE_URL');

  /// Website base URL without a trailing slash.
  static String get webBaseUrl => resolveWebBaseUrl(_webBaseUrl, apiBaseUrl);

  /// [web] when set, else the scheme://host[:port] of [api].
  static String resolveWebBaseUrl(String web, String api) {
    final w = web.trim();
    if (w.isNotEmpty) return w.replaceFirst(RegExp(r'/+$'), '');
    final u = Uri.parse(api);
    return Uri(
      scheme: u.scheme,
      host: u.host,
      port: u.hasPort ? u.port : null,
    ).toString();
  }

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
