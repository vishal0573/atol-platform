import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/features/approvals/domain/approval_models.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';

/// Icon, colour and text of a pending approval type, so the kind is never
/// shown by colour alone.
class ApprovalTypeStyle {
  const ApprovalTypeStyle(this.icon, this.solid, this.tint, this.text);

  factory ApprovalTypeStyle.of(PendingApproval a) => switch (a.type) {
    ApprovalType.vendorOnboard => const ApprovalTypeStyle(
      Icons.person_add_alt_1,
      AtolColors.blue,
      AtolColors.blue50,
      AtolColors.blueDark,
    ),
    ApprovalType.blacklist => const ApprovalTypeStyle(
      Icons.block,
      AtolColors.danger,
      AtolColors.dangerTint,
      AtolColors.danger,
    ),
    ApprovalType.blacklistLift => const ApprovalTypeStyle(
      Icons.lock_open,
      AtolColors.warning,
      AtolColors.warningTint,
      AtolColors.warningText,
    ),
    ApprovalType.deadlineExtension => const ApprovalTypeStyle(
      Icons.update,
      AtolColors.blue,
      AtolColors.blue50,
      AtolColors.blueDark,
    ),
    ApprovalType.costlierSelection => const ApprovalTypeStyle(
      Icons.trending_up,
      AtolColors.warning,
      AtolColors.warningTint,
      AtolColors.warningText,
    ),
    ApprovalType.changeRequest => const ApprovalTypeStyle(
      Icons.edit_note,
      AtolColors.blue,
      AtolColors.blue50,
      AtolColors.blueDark,
    ),
  };

  final IconData icon;
  final Color solid;
  final Color tint;
  final Color text;
}

String approvalTypeLabel(AppLocalizations l, PendingApproval a) =>
    switch (a.type) {
      ApprovalType.vendorOnboard => l.apr_type_vendor,
      ApprovalType.blacklist =>
        a.isSuspension ? l.apr_type_suspension : l.apr_type_blacklist,
      ApprovalType.blacklistLift => l.apr_type_lift,
      ApprovalType.deadlineExtension => l.apr_type_extension,
      ApprovalType.costlierSelection => l.apr_type_costlier,
      ApprovalType.changeRequest => l.apr_type_change,
    };

/// What a change request is about, in words (the kind the server sent).
String changeKindLabel(AppLocalizations l, String? kind) => switch (kind) {
  'ROLE_PERMISSIONS' => l.apr_kind_role_permissions,
  'ROLE_FIELD_GROUPS' => l.apr_kind_role_field_groups,
  'SETTING' => l.apr_kind_setting,
  'AI_SETTINGS' => l.apr_kind_ai,
  'FUNNEL_TARGETS' => l.apr_kind_targets,
  'ORG_STRUCTURE' => l.apr_kind_org_structure,
  'ORG_LEVELS' => l.apr_kind_org_levels,
  'EMPLOYEES' => l.apr_kind_employees,
  'ROLE_ADMIN' => l.apr_kind_role_admin,
  'ESCALATION_LADDER' => l.apr_kind_ladder,
  'TREND_ALERTS' => l.apr_kind_trend,
  'SETTING_RESET' => l.apr_kind_setting_reset,
  _ => l.apr_type_change,
};

/// The operation of an organisation or employee change request, in words;
/// null for an operation this app does not know (the summary then leaves it out).
String? changeOpLabel(AppLocalizations l, String? op) => switch (op) {
  'ZONE_CREATE' => l.apr_op_zone_create,
  'ZONE_UPDATE' => l.apr_op_zone_update,
  'REGION_CREATE' => l.apr_op_region_create,
  'REGION_UPDATE' => l.apr_op_region_update,
  'BRANCH_CREATE' => l.apr_op_branch_create,
  'BRANCH_UPDATE' => l.apr_op_branch_update,
  'BRANCH_WORKING_HOURS' => l.apr_op_branch_working_hours,
  'BRANCH_COVERAGE' => l.apr_op_branch_coverage,
  'HOLIDAY_CREATE' => l.apr_op_holiday_create,
  'HOLIDAY_REMOVE' => l.apr_op_holiday_remove,
  'LEVEL_RENAME' => l.apr_op_level_rename,
  'VERTICAL_LEVELS' => l.apr_op_vertical_levels,
  'DESIGNATION_CREATE' => l.apr_op_designation_create,
  'DESIGNATION_UPDATE' => l.apr_op_designation_update,
  'EMPLOYEE_CREATE' => l.apr_op_employee_create,
  'EMPLOYEE_UPDATE' => l.apr_op_employee_update,
  'EMPLOYEE_DEACTIVATE' => l.apr_op_employee_deactivate,
  'EMPLOYEE_BRANCHES' => l.apr_op_employee_branches,
  'ROLE_CREATE' => l.apr_op_role_create,
  'ROLE_UPDATE' => l.apr_op_role_update,
  'ROLE_DEACTIVATE' => l.apr_op_role_deactivate,
  'USER_ROLES' => l.apr_op_user_roles,
  'LADDER_SAVE' => l.apr_op_ladder_save,
  'TREND_CONFIG' => l.apr_op_trend_config,
  'SETTING_RESET' => l.apr_op_setting_reset,
  _ => null,
};

/// A value from a change request as short text. Lists are joined, empty
/// values read "empty", yes/no follow the language.
String changeValueText(AppLocalizations l, Object? v) {
  if (v == null) return l.apr_value_empty;
  if (v is bool) return v ? l.apr_value_yes : l.apr_value_no;
  if (v is List) {
    return v.isEmpty
        ? l.apr_value_empty
        : v.map((e) => changeValueText(l, e)).join(', ');
  }
  if (v is Map) {
    return v.entries
        .map((e) => '${e.key}: ${changeValueText(l, e.value)}')
        .join('; ');
  }
  final text = v.toString();
  return text.isEmpty ? l.apr_value_empty : text;
}

/// Old value to new value for each field of a change request. A permission
/// set shows "will be added" / "will be removed" lists.
class ChangeDiffView extends StatelessWidget {
  const ChangeDiffView({required this.changes, super.key});

  final List<ChangeDiffLine> changes;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (final c in changes)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: AtolColors.neutralTint,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: AtolColors.border),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(_fieldLabel(l, c), style: t.titleSmall),
                  const SizedBox(height: 8),
                  if (c.field == 'added')
                    _Line(
                      icon: Icons.add_circle_outline,
                      color: AtolColors.success,
                      label: l.apr_diff_added,
                      value: changeValueText(l, c.after),
                    )
                  else if (c.field == 'removed')
                    _Line(
                      icon: Icons.remove_circle_outline,
                      color: AtolColors.danger,
                      label: l.apr_diff_removed,
                      value: changeValueText(l, c.before),
                    )
                  else if (!c.hasBefore)
                    _Line(
                      icon: Icons.arrow_forward,
                      color: AtolColors.blueDark,
                      label: l.apr_change_new_only,
                      value: changeValueText(l, c.after),
                    )
                  else ...[
                    _Line(
                      icon: Icons.history,
                      color: AtolColors.textSecondary,
                      label: l.apr_diff_now,
                      value: changeValueText(l, c.before),
                    ),
                    const SizedBox(height: 4),
                    _Line(
                      icon: Icons.arrow_forward,
                      color: AtolColors.blueDark,
                      label: l.apr_diff_new,
                      value: changeValueText(l, c.after),
                    ),
                  ],
                ],
              ),
            ),
          ),
      ],
    );
  }

  static String _fieldLabel(AppLocalizations l, ChangeDiffLine c) =>
      switch (c.field) {
        'added' => l.apr_diff_added,
        'removed' => l.apr_diff_removed,
        _ => c.field,
      };
}

class _Line extends StatelessWidget {
  const _Line({
    required this.icon,
    required this.color,
    required this.label,
    required this.value,
  });

  final IconData icon;
  final Color color;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon, size: 20, color: color),
        const SizedBox(width: 8),
        Expanded(
          child: Text.rich(
            TextSpan(
              children: [
                TextSpan(
                  text: '$label: ',
                  style: t.bodyMedium?.copyWith(
                    color: AtolColors.textSecondary,
                  ),
                ),
                TextSpan(text: value, style: t.bodyMedium),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

String approvalAgeLabel(AppLocalizations l, PendingApproval a, DateTime now) {
  final d = a.ageDays(now);
  return d == 0 ? l.apr_age_today : l.apr_age_days(d);
}

/// Pill with the type icon and name.
class ApprovalTypeChip extends StatelessWidget {
  const ApprovalTypeChip({required this.approval, super.key});

  final PendingApproval approval;

  @override
  Widget build(BuildContext context) {
    final s = ApprovalTypeStyle.of(approval);
    final label = approvalTypeLabel(AppLocalizations.of(context), approval);
    return Semantics(
      label: label,
      excludeSemantics: true,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: BoxDecoration(
          color: s.tint,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: s.solid),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(s.icon, size: 18, color: s.solid),
            const SizedBox(width: 6),
            Flexible(
              child: Text(
                label,
                style: Theme.of(
                  context,
                ).textTheme.labelMedium?.copyWith(color: s.text),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// One row of the approval queue (M-APR-01): type, name, who asked, age.
class ApprovalCard extends StatelessWidget {
  const ApprovalCard({
    required this.approval,
    required this.now,
    required this.onTap,
    super.key,
  });

  final PendingApproval approval;
  final DateTime now;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    return Card(
      margin: EdgeInsets.zero,
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 72),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Align(
                        alignment: Alignment.centerLeft,
                        child: ApprovalTypeChip(approval: approval),
                      ),
                    ),
                    const Icon(Icons.chevron_right),
                  ],
                ),
                const SizedBox(height: 8),
                Text(approval.title, style: t.titleMedium),
                if (approval.isChangeRequest)
                  Text(
                    changeKindLabel(l, approval.subtype),
                    style: t.bodyMedium?.copyWith(
                      color: AtolColors.textSecondary,
                    ),
                  ),
                const SizedBox(height: 4),
                Text(
                  [
                    if (approval.requestedByName != null)
                      l.apr_requested_by(approval.requestedByName!),
                    approvalAgeLabel(l, approval, now),
                  ].join(' - '),
                  style: t.bodyMedium?.copyWith(
                    color: AtolColors.textSecondary,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
