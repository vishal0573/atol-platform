import 'package:atol_mobile/core/data/api_support.dart';
import 'package:flutter/foundation.dart';

/// What is waiting for a decision (`GET /approvals/pending`).
enum ApprovalType {
  vendorOnboard('VENDOR_ONBOARD'),
  blacklist('BLACKLIST'),
  blacklistLift('BLACKLIST_LIFT'),
  deadlineExtension('DEADLINE_EXTENSION'),
  costlierSelection('COSTLIER_SELECTION'),
  changeRequest('CHANGE_REQUEST');

  const ApprovalType(this.code);

  final String code;

  static ApprovalType? fromCode(String? code) {
    for (final t in values) {
      if (t.code == code) return t;
    }
    return null;
  }
}

/// One field of an administrative change request: what it is now and what it
/// would become (either may be absent, for example a permission only added).
@immutable
class ChangeDiffLine {
  const ChangeDiffLine({required this.field, this.before, this.after});

  factory ChangeDiffLine.fromJson(Map<String, dynamic> j) => ChangeDiffLine(
    field: asString(j['field']) ?? '-',
    before: j['before'],
    after: j['after'],
  );

  final String field;
  final Object? before;
  final Object? after;

  bool get hasBefore => before != null;
  bool get hasAfter => after != null;
}

/// One pending approval in my scope. The decision goes to [approvePath] or
/// [rejectPath] (the endpoints of the module that owns the request).
@immutable
class PendingApproval {
  const PendingApproval({
    required this.key,
    required this.type,
    required this.entityId,
    required this.title,
    required this.requestedAt,
    required this.approvePath,
    required this.rejectPath,
    this.subtype,
    this.requestedByName,
    this.note,
    this.reasonRequiredOnReject = true,
    this.variancePct,
    this.requestedDeadlineAt,
    this.changes = const [],
    this.stale,
    this.op,
  });

  /// Null when the API sends a type this app does not know yet.
  static PendingApproval? tryParse(Map<String, dynamic> j) {
    final type = ApprovalType.fromCode(asString(j['type']));
    final id = asString(j['entityId']);
    final approve = asString(j['approvePath']);
    final reject = asString(j['rejectPath']);
    if (type == null || id == null || approve == null || reject == null) {
      return null;
    }
    final detail = j['detail'] is Map
        ? Map<String, dynamic>.from(j['detail'] as Map)
        : null;
    return PendingApproval(
      key: asString(j['key']) ?? '${type.code}:$id',
      type: type,
      entityId: id,
      title: asString(j['title']) ?? '-',
      subtype: asString(j['subtype']),
      requestedByName: asString(j['requestedByName']),
      requestedAt: asDate(j['requestedAt'])?.toLocal() ?? DateTime.now(),
      note: asString(j['note']),
      approvePath: approve,
      rejectPath: reject,
      reasonRequiredOnReject: j['reasonRequiredOnReject'] != false,
      variancePct: detail?['variancePct'] is num
          ? (detail!['variancePct'] as num).toDouble()
          : null,
      requestedDeadlineAt: asDate(detail?['requestedDeadlineAt'])?.toLocal(),
      changes: [
        if (detail?['diff'] is List)
          for (final d in detail!['diff'] as List)
            if (d is Map) ChangeDiffLine.fromJson(d.cast<String, dynamic>()),
      ],
      stale: asString(detail?['stale']),
      op: asString(detail?['op']),
    );
  }

  final String key;
  final ApprovalType type;
  final String entityId;
  final String title;

  /// `BLACKLIST` or `SUSPENSION` for blacklist items, the vendor type for a
  /// new vendor.
  final String? subtype;
  final String? requestedByName;
  final DateTime requestedAt;
  final String? note;
  final String approvePath;
  final String rejectPath;
  final bool reasonRequiredOnReject;

  /// Costlier selection: percent above the cheapest live quote.
  final double? variancePct;

  /// Deadline extension: the deadline that was asked for.
  final DateTime? requestedDeadlineAt;

  /// Change request: the fields that would change, from the live comparison.
  final List<ChangeDiffLine> changes;

  /// Change request that can no longer be applied (`NO_CHANGE`, `UNKNOWN_KIND`
  /// or the reason the check failed): it can only be rejected.
  final String? stale;

  /// Organisation and employee change requests: the operation (for example
  /// `BRANCH_CREATE`). Absent when the server does not send it.
  final String? op;

  bool get isChangeRequest => type == ApprovalType.changeRequest;

  bool get canApprove => stale == null;

  bool get isSuspension => subtype == 'SUSPENSION';

  /// Whole days waiting at [now] (0 for today).
  int ageDays(DateTime now) =>
      now.difference(requestedAt).inDays.clamp(0, 100000);
}

/// The approval queue as the server sent it. [cappedAt] is set when the
/// server read only the newest N of some kind, so the list may be incomplete.
class PendingApprovals {
  const PendingApprovals(this.items, {this.cappedAt});

  final List<PendingApproval> items;
  final int? cappedAt;
}
