import 'dart:convert';

import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/errors/failure.dart';

/// A value together with where it came from. [fromCache] is true when the
/// network was unreachable and the last saved answer is shown instead.
class Cached<T> {
  const Cached(this.value, {this.fromCache = false, this.updatedAt});

  final T value;
  final bool fromCache;
  final DateTime? updatedAt;
}

/// Last good API answer per key, stored in drift (offline viewing).
class JsonCacheStore {
  JsonCacheStore(this._db, {DateTime Function()? clock})
    : _now = clock ?? DateTime.now;

  final AppDatabase _db;
  final DateTime Function() _now;

  Future<void> put(String key, Object? json) => _db
      .into(_db.jsonCache)
      .insertOnConflictUpdate(
        JsonCacheCompanion.insert(
          key: key,
          json: jsonEncode(json),
          updatedAt: _now(),
        ),
      );

  Future<({Object? json, DateTime updatedAt})?> get(String key) async {
    final row = await (_db.select(
      _db.jsonCache,
    )..where((t) => t.key.equals(key))).getSingleOrNull();
    if (row == null) return null;
    return (json: jsonDecode(row.json), updatedAt: row.updatedAt);
  }

  /// Fetches fresh data and saves it. When the phone is offline
  /// ([NetworkFailure]) the saved answer is returned instead; with nothing
  /// saved the failure is rethrown so the screen can show its error state.
  Future<Cached<T>> fetch<T>({
    required String key,
    required Future<Object?> Function() load,
    required T Function(Object? json) parse,
  }) async {
    try {
      final json = await load();
      await put(key, json);
      return Cached(parse(json), updatedAt: _now());
    } on NetworkFailure {
      final saved = await get(key);
      if (saved == null) rethrow;
      return Cached(
        parse(saved.json),
        fromCache: true,
        updatedAt: saved.updatedAt,
      );
    }
  }
}
