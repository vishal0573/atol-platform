import 'package:atol_mobile/core/theme/status_style.dart';
import 'package:atol_mobile/core/theme/status_tokens.g.dart';
import 'package:flutter/material.dart';

/// Status badge from the master table (doc 03 s2): tint background, solid
/// border, icon and text, so colour is never the only signal.
class StatusChip extends StatelessWidget {
  const StatusChip({required this.entity, required this.status, super.key});

  /// Entity slug, for example `enquiry`, `placement`, `quote`.
  final String entity;

  /// Status key, for example `posted`, `fully_placed`.
  final String status;

  @override
  Widget build(BuildContext context) {
    final lang = Localizations.localeOf(context).languageCode;
    final token = statusTokens['$entity.$status'];
    final color = token?.color ?? StatusColor.grey;
    final label = token?.label(lang) ?? status;
    final icon = token?.icon ?? Icons.help_outline;
    return Semantics(
      label: label,
      excludeSemantics: true,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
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
                label,
                style: Theme.of(
                  context,
                ).textTheme.labelMedium?.copyWith(color: color.text),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
