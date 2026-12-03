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

@DriftDatabase(tables: [Outbox])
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

  @override
  int get schemaVersion => 1;
}
