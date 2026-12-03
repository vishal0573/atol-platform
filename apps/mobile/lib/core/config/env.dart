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
}
