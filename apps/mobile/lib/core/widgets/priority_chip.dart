import 'package:atol_mobile/core/theme/status_style.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';

/// Urgent (orange, flame) and Critical (red) markers from the design system
/// (doc 03 s2.4). Normal shows nothing.
class PriorityChip extends StatelessWidget {
  const PriorityChip({required this.priority, super.key});

  /// `NORMAL`, `URGENT` or `CRITICAL`.
  final String priority;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final critical = priority == 'CRITICAL';
    if (!critical && priority != 'URGENT') return const SizedBox.shrink();
    final color = critical ? StatusColor.red : StatusColor.orange;
    final label = critical ? l.priority_critical : l.priority_urgent;
    return Semantics(
      label: label,
      excludeSemantics: true,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: BoxDecoration(
          color: critical ? color.solid : color.tint,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: color.solid),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              critical ? Icons.error : Icons.local_fire_department,
              size: 18,
              color: critical ? Colors.white : color.solid,
            ),
            const SizedBox(width: 6),
            Flexible(
              child: Text(
                label,
                style: Theme.of(context).textTheme.labelMedium?.copyWith(
                  color: critical ? Colors.white : color.text,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
