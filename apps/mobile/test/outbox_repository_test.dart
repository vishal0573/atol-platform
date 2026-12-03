import 'dart:io';

import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/db/outbox_repository.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  late Directory dir;
  late File file;

  setUp(() {
    dir = Directory.systemTemp.createTempSync('atol_outbox_');
    file = File('${dir.path}/test.sqlite');
  });

  tearDown(() {
    if (dir.existsSync()) dir.deleteSync(recursive: true);
  });

  test('a queued write survives closing and reopening the database', () async {
    var db = AppDatabase.file(file);
    final entry = await OutboxRepository(db).enqueue(
      method: 'post',
      path: '/quotes',
      body: {'ratePaise': 12500000, 'requirementId': 'r1'},
    );
    expect(entry.status, OutboxStatus.pending);
    expect(entry.idempotencyKey, entry.id);
    await db.close();

    db = AppDatabase.file(file);
    addTearDown(db.close);
    final pending = await OutboxRepository(db).pending();
    expect(pending, hasLength(1));
    expect(pending.single.id, entry.id);
    expect(pending.single.method, 'POST');
    expect(pending.single.body, contains('12500000'));
    expect(pending.single.attempts, 0);
  });

  group('state transitions', () {
    late AppDatabase db;
    late OutboxRepository repo;

    setUp(() {
      db = AppDatabase.memory();
      repo = OutboxRepository(db);
    });
    tearDown(() => db.close());

    test('markSent removes the entry from pending', () async {
      final e = await repo.enqueue(method: 'POST', path: '/a');
      await repo.markSent(e.id);
      expect(await repo.pending(), isEmpty);
    });

    test(
      'markFailed keeps it pending until max attempts, then failed',
      () async {
        final e = await repo.enqueue(method: 'POST', path: '/a');
        await repo.markFailed(e.id, error: 'NETWORK');
        var p = await repo.pending();
        expect(p.single.attempts, 1);
        expect(p.single.lastError, 'NETWORK');
        for (var i = 1; i < OutboxRepository.maxAttempts; i++) {
          await repo.markFailed(e.id, error: 'NETWORK');
        }
        p = await repo.pending();
        expect(p, isEmpty);
        expect((await repo.failed()).single.status, OutboxStatus.failed);
        await repo.retry(e.id);
        expect(await repo.pending(), hasLength(1));
      },
    );

    test('permanent failure goes straight to failed', () async {
      final e = await repo.enqueue(method: 'POST', path: '/a');
      await repo.markFailed(
        e.id,
        error: 'QUOTE_DEADLINE_PASSED',
        permanent: true,
      );
      expect(await repo.pending(), isEmpty);
      expect(await repo.failed(), hasLength(1));
    });

    test('pending is ordered oldest first; unsent count streams', () async {
      var t = DateTime.utc(2026, 12);
      final r = OutboxRepository(
        db,
        clock: () => t = t.add(const Duration(minutes: 1)),
      );
      final a = await r.enqueue(method: 'POST', path: '/1');
      final b = await r.enqueue(method: 'POST', path: '/2');
      expect((await r.pending()).map((e) => e.id), [a.id, b.id]);
      expect(await r.watchUnsentCount().first, 2);
    });
  });
}
