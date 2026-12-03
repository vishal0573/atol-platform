import 'package:atol_mobile/core/theme/colors.dart';
import 'package:flutter/material.dart';

/// Icon, small label and value on one row. The value wraps onto more lines
/// instead of being cut off, so it holds at 130% text.
class InfoRow extends StatelessWidget {
  const InfoRow({
    required this.icon,
    required this.label,
    required this.value,
    super.key,
  });

  final IconData icon;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Semantics(
      container: true,
      label: '$label: $value',
      excludeSemantics: true,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 8),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(icon, size: 24, color: AtolColors.neutral),
            const SizedBox(width: 16),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    label,
                    style: t.bodySmall?.copyWith(
                      color: AtolColors.textSecondary,
                    ),
                  ),
                  Text(value, style: t.bodyLarge),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
