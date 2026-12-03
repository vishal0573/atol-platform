import 'dart:convert';

import 'package:atol_mobile/core/db/app_database.dart';
import 'package:dio/dio.dart';
import 'package:drift/drift.dart';
import 'package:uuid/uuid.dart';

/// Offline write queue. Local-first: the write is stored before any network
/// call, and the UI shows "Not sent" until [markSent].
class OutboxRepository {
  OutboxRepository(this._db, {Uuid? uuid, DateTime Function()? clock})
    : _uuid = uuid ?? const Uuid(),
      _now = clock ?? DateTime.now;

  final AppDatabase _db;
  final Uuid _uuid;
  final DateTime Function() _now;

  /// After this many failed attempts an entry becomes `failed`.
  static const maxAttempts = 8;

  Future<OutboxEntry> enqueue({
    required String method,
    required String path,
    Map<String, dynamic>? body,
  }) async {
    final id = _uuid.v4();
    final entry = OutboxCompanion.insert(
      id: id,
      idempotencyKey: id,
      method: method.toUpperCase(),
      path: path,
      body: Value(body == null ? null : jsonEncode(body)),
      createdAt: _now(),
      status: OutboxStatus.pending,
    );
    await _db.into(_db.outbox).insert(entry);
    return (_db.select(_db.outbox)..where((t) => t.id.equals(id))).getSingle();
  }

  /// Entries still to be sent, oldest first.
  Future<List<OutboxEntry>> pending() =>
      (_db.select(_db.outbox)
            ..where((t) => t.status.equalsValue(OutboxStatus.pending))
            ..orderBy([(t) => OrderingTerm.asc(t.createdAt)]))
          .get();

  /// Entries the user must look at (permanent failures).
  Future<List<OutboxEntry>> failed() =>
      (_db.select(_db.outbox)
            ..where((t) => t.status.equalsValue(OutboxStatus.failed))
            ..orderBy([(t) => OrderingTerm.asc(t.createdAt)]))
          .get();

  /// Live count of unsent entries (pending + failed) for the status bar.
  Stream<int> watchUnsentCount() {
    final count = _db.outbox.id.count();
    final q = _db.selectOnly(_db.outbox)
      ..addColumns([count])
      ..where(
        _db.outbox.status.equalsValue(OutboxStatus.pending) |
            _db.outbox.status.equalsValue(OutboxStatus.failed),
      );
    return q.map((r) => r.read(count) ?? 0).watchSingle();
  }

  Future<void> markSent(String id) =>
      (_db.update(_db.outbox)..where((t) => t.id.equals(id))).write(
        const OutboxCompanion(
          status: Value(OutboxStatus.sent),
          lastError: Value(null),
        ),
      );

  /// Records a failed attempt. [permanent] (a business rejection) or too many
  /// attempts moves the entry to `failed`; otherwise it stays `pending`.
  Future<void> markFailed(
    String id, {
    required String error,
    bool permanent = false,
  }) async {
    final row = await (_db.select(
      _db.outbox,
    )..where((t) => t.id.equals(id))).getSingle();
    final attempts = row.attempts + 1;
    final failed = permanent || attempts >= maxAttempts;
    await (_db.update(_db.outbox)..where((t) => t.id.equals(id))).write(
      OutboxCompanion(
        attempts: Value(attempts),
        lastError: Value(error),
        status: Value(failed ? OutboxStatus.failed : OutboxStatus.pending),
      ),
    );
  }

  /// User tapped retry on a failed entry.
  Future<void> retry(String id) =>
      (_db.update(_db.outbox)..where((t) => t.id.equals(id))).write(
        const OutboxCompanion(
          status: Value(OutboxStatus.pending),
          attempts: Value(0),
        ),
      );

  /// Sends every pending entry in order through [dio] using the entry's
  /// idempotency key. Stops at the first network failure (still offline).
  Future<void> flush(Dio dio) async {
    for (final e in await pending()) {
      try {
        await dio.request<dynamic>(
          e.path,
          data: e.body == null ? null : jsonDecode(e.body!),
          options: Options(
            method: e.method,
            headers: {'Idempotency-Key': e.idempotencyKey},
          ),
        );
        await markSent(e.id);
      } on DioException catch (ex) {
        final status = ex.response?.statusCode;
        if (status == null) {
          await markFailed(e.id, error: 'NETWORK');
          return;
        }
        final code = (ex.response?.data is Map)
            ? (ex.response!.data as Map)['code'] as String?
            : null;
        // 4xx (except 408/429) are business rejections: do not auto-retry.
        final permanent = status >= 400 && status < 500 && status != 429;
        await markFailed(
          e.id,
          error: code ?? 'HTTP_$status',
          permanent: permanent,
        );
      }
    }
  }
}
