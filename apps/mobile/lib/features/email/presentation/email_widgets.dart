import 'package:atol_mobile/core/theme/status_style.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/features/email/domain/email_models.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';

/// Small coloured chip: icon + text + colour (never colour alone).
class MiniChip extends StatelessWidget {
  const MiniChip({
    required this.color,
    required this.icon,
    required this.text,
    super.key,
  });

  final StatusColor color;
  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
    decoration: BoxDecoration(
      color: color.tint,
      borderRadius: BorderRadius.circular(999),
      border: Border.all(color: color.solid),
    ),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 18, color: color.solid),
        const SizedBox(width: 6),
        Flexible(
          child: Text(
            text,
            style: Theme.of(
              context,
            ).textTheme.labelMedium?.copyWith(color: color.text),
          ),
        ),
      ],
    ),
  );
}

/// Overdue / urgent chips of a thread.
class ThreadChips extends StatelessWidget {
  const ThreadChips({required this.row, super.key});

  final EmailThreadRow row;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        if (row.overdue)
          MiniChip(
            color: StatusColor.red,
            icon: Icons.alarm,
            text: l.email_overdue,
          ),
        if (row.urgent)
          MiniChip(
            color: StatusColor.orange,
            icon: Icons.priority_high,
            text: l.email_urgent,
          ),
        if (!row.overdue && !row.urgent)
          MiniChip(
            color: StatusColor.blue,
            icon: Icons.mark_email_unread_outlined,
            text: l.email_waiting,
          ),
      ],
    );
  }
}

/// "Reply due 03-Dec 10:30 am" (or nothing when there is no timer).
String? dueText(BuildContext context, EmailThreadRow r) {
  final at = r.slaDueAt;
  if (at == null) return null;
  return AppLocalizations.of(
    context,
  ).email_reply_due('${AtolDates.date(at)} ${AtolDates.timeOf(context, at)}');
}
