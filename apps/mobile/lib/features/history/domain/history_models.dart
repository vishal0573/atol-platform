import 'package:atol_mobile/core/data/api_support.dart';
import 'package:flutter/foundation.dart';

/// One changed field of a history entry (values are already masked by the
/// server for the roles that may not see them).
@immutable
class HistoryChange {
  const HistoryChange({required this.field, this.before, this.after});

  factory HistoryChange.fromJson(Map<String, dynamic> j) => HistoryChange(
    field: asString(j['field']) ?? '-',
    before: j['before'],
    after: j['after'],
  );

  final String field;
  final Object? before;
  final Object? after;
}

/// What happened, from the audit action.
enum HistoryAction {
  create,
  update,
  remove,
  approve,
  reject,
  other;

  static HistoryAction parse(String? code) => switch (code) {
    'CREATE' => create,
    'UPDATE' => update,
    'DEACTIVATE' => remove,
    'APPROVE' => approve,
    'REJECT' => reject,
    _ => other,
  };
}

/// One line of a record's history (`GET /audit/records/:entity/:id`).
@immutable
class HistoryEntry {
  const HistoryEntry({
    required this.id,
    required this.at,
    required this.action,
    this.actorName,
    this.reason,
    this.changes = const [],
  });

  factory HistoryEntry.fromJson(Map<String, dynamic> j) => HistoryEntry(
    id: asString(j['id']) ?? '',
    at: asDate(j['at'])?.toLocal() ?? DateTime.now(),
    action: HistoryAction.parse(asString(j['action'])),
    actorName: asString(j['actorName']),
    reason: asString(j['reason']),
    changes: [
      if (j['diff'] is List)
        for (final d in j['diff'] as List)
          if (d is Map) HistoryChange.fromJson(d.cast<String, dynamic>()),
    ],
  );

  final String id;
  final DateTime at;
  final HistoryAction action;
  final String? actorName;
  final String? reason;
  final List<HistoryChange> changes;
}

/// A page of history, newest first, and the cursor of the next older page.
@immutable
class HistoryPage {
  const HistoryPage({required this.items, this.next});

  final List<HistoryEntry> items;
  final String? next;
}
