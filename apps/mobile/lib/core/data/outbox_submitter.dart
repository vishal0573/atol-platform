import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/db/outbox_repository.dart';
import 'package:dio/dio.dart';

enum SubmitStatus { sent, queued, rejected }

/// Result of a write that goes through the outbox.
class SubmitResult {
  const SubmitResult(this.status, {this.entryId, this.code});

  final SubmitStatus status;

  /// Outbox entry (kept while [status] is `queued`).
  final String? entryId;

  /// API error code when [status] is `rejected`.
  final String? code;

  bool get sent => status == SubmitStatus.sent;
  bool get queued => status == SubmitStatus.queued;
  bool get rejected => status == SubmitStatus.rejected;
}

/// Local-first write: store in the outbox, try to send at once, and report
/// whether it went through, is waiting ("Not sent") or was rejected by a
/// business rule (the entry is dropped so the user can correct and resend).
/// `okCodes` (see `submit`) are rejection codes that mean "already done".
class OutboxSubmitter {
  OutboxSubmitter({required this.outbox, required this.dio});

  final OutboxRepository outbox;
  final Dio dio;

  Future<SubmitResult> submit({
    required String method,
    required String path,
    Map<String, dynamic>? body,
    Set<String> okCodes = const {}, // codes that mean "already done" = sent
  }) async {
    final entry = await outbox.enqueue(method: method, path: path, body: body);
    try {
      await outbox.flush(dio);
    } on Object {
      // Offline or signed out: the entry simply stays queued.
    }
    final now = await outbox.byId(entry.id);
    if (now == null || now.status == OutboxStatus.sent) {
      return const SubmitResult(SubmitStatus.sent);
    }
    if (now.status == OutboxStatus.failed) {
      await outbox.discard(now.id);
      // The server says the wanted state already holds (for example the task
      // was acknowledged on another phone): that is a success for the user.
      if (okCodes.contains(now.lastError)) {
        return const SubmitResult(SubmitStatus.sent);
      }
      return SubmitResult(SubmitStatus.rejected, code: now.lastError);
    }
    return SubmitResult(SubmitStatus.queued, entryId: now.id);
  }
}
