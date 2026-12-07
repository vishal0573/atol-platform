import 'package:atol_mobile/core/data/api_support.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/foundation.dart';

/// One row of the in-app inbox (`GET /me/notifications`). The API sends
/// message keys and parameters, not text, so the app writes the sentence in
/// the user's language ([notificationTitle], [notificationBody]).
@immutable
class AppNotification {
  const AppNotification({
    required this.id,
    required this.type,
    required this.titleKey,
    required this.severity,
    required this.requiresAck,
    required this.createdAt,
    this.bodyKey,
    this.params = const {},
    this.entityType,
    this.entityId,
    this.deepLink,
    this.readAt,
    this.acknowledgedAt,
  });

  factory AppNotification.fromJson(Map<String, dynamic> j) => AppNotification(
    id: j['id'] as String,
    type: asString(j['type']) ?? '',
    titleKey: asString(j['titleKey']) ?? '',
    bodyKey: asString(j['bodyKey']),
    params: {
      for (final e in ((j['params'] as Map?) ?? const {}).entries)
        if (e.value != null) e.key.toString(): e.value.toString(),
    },
    severity: (j['severity'] as String? ?? 'INFO').toUpperCase(),
    requiresAck: j['requiresAck'] == true,
    createdAt: asDate(j['createdAt']) ?? DateTime.now(),
    entityType: asString(j['entityType']),
    entityId: asString(j['entityId']),
    deepLink: asString(j['deepLink']),
    readAt: asDate(j['readAt']),
    acknowledgedAt: asDate(j['acknowledgedAt']),
  );

  final String id;

  /// Event type, for example `task.assigned` or `wa.message_assigned`.
  final String type;
  final String titleKey;
  final String? bodyKey;
  final Map<String, String> params;

  /// `INFO`, `WARN` or `CRITICAL`.
  final String severity;
  final bool requiresAck;
  final DateTime createdAt;
  final String? entityType;
  final String? entityId;
  final String? deepLink;
  final DateTime? readAt;
  final DateTime? acknowledgedAt;

  bool get unread => readAt == null;
  bool get needsAck => requiresAck && acknowledgedAt == null;

  AppNotification copyWith({DateTime? readAt, DateTime? acknowledgedAt}) =>
      AppNotification(
        id: id,
        type: type,
        titleKey: titleKey,
        bodyKey: bodyKey,
        params: params,
        severity: severity,
        requiresAck: requiresAck,
        createdAt: createdAt,
        entityType: entityType,
        entityId: entityId,
        deepLink: deepLink,
        readAt: readAt ?? this.readAt,
        acknowledgedAt: acknowledgedAt ?? this.acknowledgedAt,
      );
}

/// Title in the user's language: by message key when known, else by event type.
String notificationTitle(AppLocalizations l, AppNotification n) {
  String p(String k) => n.params[k] ?? '';
  switch (n.titleKey) {
    case 'notif.wa.template_blocked.title':
      return l.notif_wa_template_blocked_title;
    case 'notif.wa.template_variable_missing.title':
      return l.notif_wa_template_variable_missing_title;
    case 'notif.wa.template_status.title':
      return l.notif_wa_template_status_title;
    case 'notif.wa.template_category.title':
      return l.notif_wa_template_category_title;
    case 'notif.wa.quality.title':
      return l.notif_wa_quality_title(p('rating'));
    case 'notif.wa.budget_80.title':
      return l.notif_wa_budget_80_title;
    case 'notif.wa.budget_100.title':
      return l.notif_wa_budget_100_title;
    case 'notif.wa.account.title':
      return l.notif_wa_account_title;
    case 'notif.wa.message_assigned.title':
      return l.notif_wa_message_assigned_title;
    case 'notif.wa.conversation_assigned.title':
      return l.notif_wa_conversation_assigned_title;
    case 'notif.message.failed.title':
      return l.notif_message_failed_title;
    case 'notif.approval.requested.title':
      return l.notif_type_approval_requested;
    case 'notif.approval.approved.title':
      return l.notif_approval_approved_title;
    case 'notif.approval.rejected.title':
      return l.notif_approval_rejected_title;
    case 'notif.vendor.approved.title':
      return l.notif_vendor_approved_title;
    case 'notif.vendor.rejected.title':
      return l.notif_vendor_rejected_title;
    case 'notif.task_reassign.title':
      return l.notif_task_reassign_title;
    case 'notif.enquiry.duplicate_override.title':
      return l.notif_enquiry_duplicate_title;
  }
  return switch (n.type) {
    'requirement.posted' => l.notif_type_requirement_posted,
    'requirement.updated' => l.notif_type_requirement_updated,
    'requirement.cancelled' => l.notif_type_requirement_cancelled,
    'quote.received' => l.notif_type_quote_received,
    'quote.revised' => l.notif_type_quote_revised,
    'quote.withdrawn' => l.notif_type_quote_withdrawn,
    'quote.not_selected' => l.notif_type_quote_not_selected,
    'quote.selected' => l.notif_type_quote_selected,
    'placement.failed' => l.notif_type_placement_failed,
    'task.assigned' => l.notif_type_task_assigned,
    'task.reassigned' => l.notif_type_task_reassigned,
    'task.ack_overdue' => l.notif_type_task_ack_overdue,
    'escalation.raised' => l.notif_type_escalation_raised,
    'escalation.acknowledged' => l.notif_type_escalation_acknowledged,
    'approval.requested' => l.notif_type_approval_requested,
    'approval.decided' => l.notif_type_approval_decided,
    'task.reassign_flagged' => l.notif_type_task_reassign_flagged,
    'enquiry.duplicate_override' => l.notif_type_enquiry_duplicate_override,
    'wa.message_assigned' => l.notif_wa_message_assigned_title,
    'wa.reply_overdue' => l.notif_type_wa_reply_overdue,
    'email.assigned' => l.notif_type_email_assigned,
    'summary.daily' => l.notif_type_summary_daily,
    _ => l.notif_generic_title,
  };
}

/// Body text, or null when there is nothing more to say than the title.
String? notificationBody(AppLocalizations l, AppNotification n) {
  String p(String k) => n.params[k] ?? '';
  switch (n.bodyKey) {
    case 'notif.wa.template_blocked.body':
      return l.notif_wa_template_blocked_body(p('template'), p('status'));
    case 'notif.wa.template_variable_missing.body':
      return l.notif_wa_template_variable_missing_body(
        p('template'),
        p('variable'),
      );
    case 'notif.wa.template_status.body':
      return l.notif_wa_template_status_body(
        p('code'),
        p('language'),
        p('status'),
      );
    case 'notif.wa.template_category.body':
      return l.notif_wa_template_category_body(
        p('code'),
        p('language'),
        p('category'),
      );
    case 'notif.wa.quality.body':
      return l.notif_wa_quality_body(p('rating'));
    case 'notif.wa.budget_80.body':
    case 'notif.wa.budget_100.body':
      return l.notif_wa_budget_body(p('month'), p('percent'));
    case 'notif.wa.account.body':
      return l.notif_wa_account_body(p('event'));
    case 'notif.wa.message_assigned.body':
      return l.notif_wa_message_assigned_body;
    case 'notif.wa.conversation_assigned.body':
      return l.notif_wa_conversation_assigned_body;
    case 'notif.message.failed.body':
      return l.notif_message_failed_body(p('code'));
    case 'notif.approval.requested.extension':
      return l.notif_approval_requested_extension(p('label'));
    case 'notif.approval.requested.costlier':
      return l.notif_approval_requested_costlier(p('label'));
    case 'notif.approval.decided.extension':
      return l.notif_approval_decided_extension(p('label'));
    case 'notif.approval.decided.costlier':
      return l.notif_approval_decided_costlier(p('label'));
    case 'notif.vendor.decided.body':
      return l.notif_vendor_decided_body(p('firm'), p('note'));
    case 'notif.task_reassign.body':
      return l.notif_task_reassign_body(
        p('name'),
        int.tryParse(p('count')) ?? 0,
      );
    case 'notif.enquiry.duplicate_override.body':
      return l.notif_enquiry_duplicate_body(
        p('who'),
        p('number'),
        p('existing'),
      );
  }
  return null;
}
