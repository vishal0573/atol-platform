import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/theme/status_style.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/features/dashboard/domain/management_dashboard.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

String redLabel(AppLocalizations l, String id) => switch (id) {
  'escalations_l2' => l.red_escalations,
  'rate_not_updated' => l.red_rate_not_updated,
  'overdue_placements' => l.red_overdue_placements,
  _ => l.red_other,
};

IconData redIcon(String id) => switch (id) {
  'escalations_l2' => Icons.priority_high,
  'rate_not_updated' => Icons.currency_rupee,
  'overdue_placements' => Icons.local_shipping_outlined,
  _ => Icons.error_outline,
};

/// Red items (ATOL-519): what is late right now, worst first. A group with
/// escalated tasks opens the task; the others are read-only on the phone.
class RedItemsSection extends StatelessWidget {
  const RedItemsSection({required this.groups, super.key});

  final List<RedGroup> groups;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    if (groups.isEmpty) {
      const c = StatusColor.green;
      return Card(
        margin: EdgeInsets.zero,
        color: c.tint,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            children: [
              Icon(Icons.check_circle, color: c.solid, size: 32),
              const SizedBox(width: 12),
              Expanded(
                child: Text(
                  l.red_none,
                  style: Theme.of(
                    context,
                  ).textTheme.titleMedium?.copyWith(color: c.text),
                ),
              ),
            ],
          ),
        ),
      );
    }
    return Column(
      children: [
        for (final g in groups)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: _RedGroupCard(group: g),
          ),
      ],
    );
  }
}

class _RedGroupCard extends StatelessWidget {
  const _RedGroupCard({required this.group});

  final RedGroup group;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    const c = StatusColor.red;
    return Card(
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(color: c.solid, width: 1.5),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(redIcon(group.id), color: c.solid, size: 28),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    redLabel(l, group.id),
                    style: t.titleMedium?.copyWith(color: c.text),
                  ),
                ),
                const SizedBox(width: 8),
                Text(
                  Inr.count(group.count),
                  style: t.headlineMedium?.copyWith(
                    color: c.text,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ],
            ),
            for (final r in group.items)
              _RedRowTile(row: r, opensTask: group.opensTask),
            if (group.count > group.items.length)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Text(
                  l.red_more(group.count - group.items.length),
                  style: t.bodyMedium,
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _RedRowTile extends StatelessWidget {
  const _RedRowTile({required this.row, required this.opensTask});

  final RedRow row;
  final bool opensTask;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final who = [row.branch, row.owner].whereType<String>().join(' | ');
    final since = row.since == null
        ? null
        : l.red_since(
            '${AtolDates.date(row.since!)} ${AtolDates.timeOf(context, row.since!)}',
          );
    final body = Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(row.number ?? '-', style: t.titleSmall),
                if (who.isNotEmpty) Text(who, style: t.bodyMedium),
                if (since != null) Text(since, style: t.bodySmall),
              ],
            ),
          ),
          if (opensTask) const Icon(Icons.chevron_right),
        ],
      ),
    );
    return Padding(
      padding: const EdgeInsets.only(top: 4),
      child: opensTask
          ? InkWell(
              borderRadius: BorderRadius.circular(8),
              onTap: () => context.push(Routes.task(row.id)),
              child: ConstrainedBox(
                constraints: const BoxConstraints(minHeight: 56),
                child: body,
              ),
            )
          : body,
    );
  }
}
