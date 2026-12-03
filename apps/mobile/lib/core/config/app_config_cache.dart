import 'package:pub_semver/pub_semver.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// True when [version] satisfies the minimum [min] (ATOL-222). Mirrors the
/// API middleware: `0.0.0` disables the gate; an unreadable version is too old.
bool isVersionAllowed(String? version, String? min) {
  if (min == null || min.isEmpty) return true;
  final Version minV;
  try {
    minV = Version.parse(min);
  } on FormatException {
    return true; // unreadable server value must never lock users out
  }
  if (minV == Version(0, 0, 0)) return true;
  if (version == null) return false;
  try {
    final v = Version.parse(version);
    // Ignore build and pre-release parts (`1.2.3+45`) like the API's coerce.
    return Version(v.major, v.minor, v.patch) >= minV;
  } on FormatException {
    return false;
  }
}

/// Last known remote config (the per-flavor minimum app version and the
/// last `/me` payload), kept so the app still gates and shows the profile
/// when offline (ATOL-222).
class AppConfigCache {
  AppConfigCache(this._prefs);

  final SharedPreferences _prefs;

  static const _minKey = 'cfg_min_app_version';
  static const _meKey = 'cfg_me_json';

  String? minVersion() => _prefs.getString(_minKey);

  Future<void> saveMinVersion(String min) => _prefs.setString(_minKey, min);

  String? meJson() => _prefs.getString(_meKey);

  Future<void> saveMeJson(String json) => _prefs.setString(_meKey, json);

  /// Drops user data on logout; the minimum version is not personal.
  Future<void> clearUserData() => _prefs.remove(_meKey);
}
