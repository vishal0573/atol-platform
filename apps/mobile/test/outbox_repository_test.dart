import 'dart:async';
import 'dart:io';

import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/db/outbox_repository.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/fake_api.dart';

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

  group('flush (ATOL-225)', () {
    late AppDatabase db;
    late OutboxRepository repo;

    setUp(() {
      db = AppDatabase.memory();
      repo = OutboxRepository(db);
    });
    tearDown(() => db.close());

    Dio dioWith(FakeAdapter a) {
      final dio = Dio(BaseOptions(baseUrl: 'http://api.test'))
        ..httpClientAdapter = a;
      return dio;
    }

    test(
      'sends the entry key as Idempotency-Key, same key on replay',
      () async {
        final e = await repo.enqueue(
          method: 'POST',
          path: '/quotes',
          body: {'ratePaise': 100},
        );
        var calls = 0;
        final a = FakeAdapter((o) {
          calls++;
          if (calls == 1) {
            throw DioException.connectionError(
              requestOptions: o,
              reason: 'off',
            );
          }
          return jsonResponse(201, {'ok': true});
        });
        await repo.flush(dioWith(a));
        // Offline: still pending, attempts not burnt, error recorded.
        var p = await repo.pending();
        expect(p.single.attempts, 0);
        expect(p.single.lastError, 'NETWORK');

        await repo.flush(dioWith(a));
        expect(await repo.pending(), isEmpty);
        expect(a.requests, hasLength(2));
        for (final r in a.requests) {
          expect(r.headers['Idempotency-Key'], e.idempotencyKey);
          expect(r.data, {'ratePaise': 100});
        }
        p = await repo.failed();
        expect(p, isEmpty);
      },
    );

    test('a business rejection is failed at once; 5xx stays queued', () async {
      await repo.enqueue(method: 'POST', path: '/a');
      await repo.flush(
        dioWith(
          FakeAdapter(
            (_) => jsonResponse(422, {'code': 'QUOTE_DEADLINE_PASSED'}),
          ),
        ),
      );
      expect(await repo.failed(), hasLength(1));
      expect((await repo.failed()).single.lastError, 'QUOTE_DEADLINE_PASSED');

      await repo.enqueue(method: 'POST', path: '/b');
      await repo.flush(
        dioWith(FakeAdapter((_) => jsonResponse(503, {'code': 'X'}))),
      );
      final p = await repo.pending();
      expect(p.single.attempts, 1);
    });

    test('IDEMPOTENCY_IN_PROGRESS and 401 are retried later', () async {
      await repo.enqueue(method: 'POST', path: '/a');
      await repo.flush(
        dioWith(
          FakeAdapter(
            (_) => jsonResponse(409, {'code': 'IDEMPOTENCY_IN_PROGRESS'}),
          ),
        ),
      );
      expect(await repo.pending(), hasLength(1));
      await repo.flush(
        dioWith(
          FakeAdapter((_) => jsonResponse(401, {'code': 'TOKEN_EXPIRED'})),
        ),
      );
      expect(await repo.pending(), hasLength(1));
      expect(await repo.failed(), isEmpty);
    });

    test(
      'sends in order and a second flush while running is ignored',
      () async {
        var t = DateTime.utc(2026, 12);
        final r = OutboxRepository(
          db,
          clock: () => t = t.add(const Duration(minutes: 1)),
        );
        await r.enqueue(method: 'POST', path: '/1');
        await r.enqueue(method: 'PUT', path: '/2');
        final gate = Completer<void>();
        final a = FakeAdapter((o) async {
          await gate.future;
          return jsonResponse(200, {});
        });
        final dio = dioWith(a);
        final first = r.flush(dio);
        await r.flush(dio); // ignored: already running
        gate.complete();
        await first;
        expect(a.requests.map((e) => e.path), ['/1', '/2']);
        expect(a.requests.map((e) => e.method), ['POST', 'PUT']);
      },
    );

    test('retry state and key survive a restart', () async {
      final dir = Directory.systemTemp.createTempSync('atol_outbox2_');
      addTearDown(() => dir.deleteSync(recursive: true));
      final file = File('${dir.path}/t.sqlite');
      var d1 = AppDatabase.file(file);
      final r1 = OutboxRepository(d1);
      final e = await r1.enqueue(method: 'POST', path: '/q');
      await r1.markFailed(e.id, error: 'HTTP_503');
      await d1.close();
      d1 = AppDatabase.file(file);
      addTearDown(d1.close);
      final again = (await OutboxRepository(d1).pending()).single;
      expect(again.attempts, 1);
      expect(again.lastError, 'HTTP_503');
      expect(again.idempotencyKey, e.idempotencyKey);
    });
  });
}
