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
    };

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
