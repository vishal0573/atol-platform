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

  /// Live list of unsent entries (pending + failed), oldest first. Screens
  /// match them by `path` to show "Not sent" on the right row.
  Stream<List<OutboxEntry>> watchUnsent() =>
      (_db.select(_db.outbox)
            ..where(
              (t) =>
                  t.status.equalsValue(OutboxStatus.pending) |
                  t.status.equalsValue(OutboxStatus.failed),
            )
            ..orderBy([(t) => OrderingTerm.asc(t.createdAt)]))
          .watch();

  Future<OutboxEntry?> byId(String id) =>
      (_db.select(_db.outbox)..where((t) => t.id.equals(id))).getSingleOrNull();

  /// Removes an entry (the user cancelled it, or it was rejected while the
  /// user was still on the form and will correct and resend).
  Future<void> discard(String id) =>
      (_db.delete(_db.outbox)..where((t) => t.id.equals(id))).go();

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

  Future<void> _setError(String id, String error) =>
      (_db.update(_db.outbox)..where((t) => t.id.equals(id))).write(
        OutboxCompanion(lastError: Value(error)),
      );

  /// User tapped retry on a failed entry.
  Future<void> retry(String id) =>
      (_db.update(_db.outbox)..where((t) => t.id.equals(id))).write(
        const OutboxCompanion(
          status: Value(OutboxStatus.pending),
          attempts: Value(0),
        ),
      );

  bool _flushing = false;

  /// Sends every pending entry in order through [dio] using the entry's
  /// idempotency key (`Idempotency-Key`), so a replay after a lost response
  /// or a restart never creates a duplicate. Stops at the first network
  /// failure (still offline) or 401 (signed out; entries stay queued).
  /// A second call while one is running does nothing.
  Future<void> flush(Dio dio) async {
    if (_flushing) return;
    _flushing = true;
    try {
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
            // Being offline is not the entry's fault: keep the attempt count.
            await _setError(e.id, 'NETWORK');
            return;
          }
          final code = (ex.response?.data is Map)
              ? (ex.response!.data as Map)['code'] as String?
              : null;
          if (status == 401) return; // keep queued; resume after sign-in
          // 4xx (except 408/429 and a request still being processed) are
          // business rejections: do not auto-retry.
          // 429 is a plain throttle only when the API names no business rule:
          // ESCALATION_LIMIT_REACHED (an hourly cap) is a rejection the
          // person must hear about, not something to replay in the background.
          final retryable =
              status == 408 ||
              (status == 429 && (code == null || code == 'RATE_LIMITED')) ||
              code == 'IDEMPOTENCY_IN_PROGRESS';
          final permanent = status >= 400 && status < 500 && !retryable;
          await markFailed(
            e.id,
            error: code ?? 'HTTP_$status',
            permanent: permanent,
          );
        }
      }
    } finally {
      _flushing = false;
    }
  }
}
