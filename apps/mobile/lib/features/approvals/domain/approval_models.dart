import 'package:atol_mobile/core/data/api_support.dart';
import 'package:flutter/foundation.dart';

/// What is waiting for a decision (`GET /approvals/pending`).
enum ApprovalType {
  vendorOnboard('VENDOR_ONBOARD'),
  blacklist('BLACKLIST'),
  blacklistLift('BLACKLIST_LIFT');

  const ApprovalType(this.code);

  final String code;

  static ApprovalType? fromCode(String? code) {
    for (final t in values) {
      if (t.code == code) return t;
    }
    return null;
  }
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

  bool get isSuspension => subtype == 'SUSPENSION';

  /// Whole days waiting at [now] (0 for today).
  int ageDays(DateTime now) =>
      now.difference(requestedAt).inDays.clamp(0, 100000);
}
