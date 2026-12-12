import 'dart:io';

import 'package:drift/drift.dart';
import 'package:drift/native.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

part 'app_database.g.dart';

/// Lifecycle of a queued write (doc 11 s4.2, trimmed to the foundation).
enum OutboxStatus { pending, sending, sent, failed }

/// Queued writes made while offline. `idempotencyKey` is sent as the
/// `Idempotency-Key` header so replays are safe.
@DataClassName('OutboxEntry')
class Outbox extends Table {
  TextColumn get id => text()();
  TextColumn get idempotencyKey => text().unique()();
  TextColumn get method => text()();
  TextColumn get path => text()();

  /// Request body as JSON text (null for bodiless writes).
  TextColumn get body => text().nullable()();
  DateTimeColumn get createdAt => dateTime()();
  IntColumn get attempts => integer().withDefault(const Constant(0))();
  TextColumn get lastError => text().nullable()();
  TextColumn get status => textEnum<OutboxStatus>()();

  @override
  Set<Column<Object>> get primaryKey => {id};
}

/// Postal PIN lookups kept on the phone so a known PIN works offline
/// (ATOL-325). One row per PIN; refreshed whenever the API answers.
@DataClassName('PinCacheEntry')
class PinCache extends Table {
  TextColumn get pin => text()();
  TextColumn get city => text()();
  TextColumn get district => text()();
  TextColumn get state => text()();

  /// Master location with this PIN, when one exists (fills a location field).
  TextColumn get locationId => text().nullable()();
  RealColumn get lat => real().nullable()();
  RealColumn get lng => real().nullable()();
  DateTimeColumn get fetchedAt => dateTime()();

  @override
  Set<Column<Object>> get primaryKey => {pin};
}

/// Last good API answer per key (lists and details) for offline viewing.
@DataClassName('JsonCacheEntry')
class JsonCache extends Table {
  TextColumn get key => text()();
  TextColumn get json => text()();
  DateTimeColumn get updatedAt => dateTime()();

  @override
  Set<Column<Object>> get primaryKey => {key};
}

@DriftDatabase(tables: [Outbox, PinCache, JsonCache])
class AppDatabase extends _$AppDatabase {
  AppDatabase(super.e);

  /// On-disk database in the app documents directory.
  factory AppDatabase.open() => AppDatabase(
    LazyDatabase(() async {
      final dir = await getApplicationDocumentsDirectory();
      return NativeDatabase.createInBackground(
        File(p.join(dir.path, 'atol.sqlite')),
      );
    }),
  );

  /// Database stored in [file] (tests reopen the same file).
  factory AppDatabase.file(File file) => AppDatabase(NativeDatabase(file));

  /// Throw-away in-memory database for tests.
  factory AppDatabase.memory() => AppDatabase(NativeDatabase.memory());

  /// Wipes everything that belongs to the signed-in person: unsent writes and
  /// the offline answer cache. The postal PIN lookups are public data and stay.
  Future<void> clearUserData() => transaction(() async {
    await delete(outbox).go();
    await delete(jsonCache).go();
  });

  /// Wipes only the offline answer cache (the unsent writes stay queued).
  Future<void> clearJsonCache() => delete(jsonCache).go();

  @override
  int get schemaVersion => 2;

  @override
  MigrationStrategy get migration => MigrationStrategy(
    onUpgrade: (m, from, to) async {
      if (from < 2) {
        await m.createTable(pinCache);
        await m.createTable(jsonCache);
      }
    },
  );
}
