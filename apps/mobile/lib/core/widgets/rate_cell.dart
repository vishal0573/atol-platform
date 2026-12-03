import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:flutter/material.dart';

/// Read-only rate display: a small label, the amount in Indian grouping
/// (₹1,25,000) with tabular figures, and an optional hint such as the last
/// rate. Wraps, never truncates, so it is safe at 130% text scale.
/// Rate entry (with voice) is a separate field, built with the quote screen.
class RateCell extends StatelessWidget {
  const RateCell({
    required this.label,
    required this.ratePaise,
    this.hint,
    this.emphasis = false,
    super.key,
  });

  final String label;

  /// Integer paise as the API sends it (`*Paise`); null shows a dash.
  final int? ratePaise;
  final String? hint;

  /// Bigger, bold amount for the main rate on a screen.
  final bool emphasis;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final amount = ratePaise == null ? '-' : Inr.fromPaise(ratePaise!);
    final amountStyle = (emphasis ? t.headlineSmall : t.titleMedium)?.copyWith(
      fontWeight: FontWeight.w700,
      fontFeatures: const [FontFeature.tabularFigures()],
    );
    return Semantics(
      container: true,
      label: '$label $amount${hint == null ? '' : ', $hint'}',
      excludeSemantics: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            label,
            style: t.bodySmall?.copyWith(color: AtolColors.textSecondary),
          ),
          Text(amount, style: amountStyle),
          if (hint != null)
            Text(
              hint!,
              style: t.bodySmall?.copyWith(color: AtolColors.textSecondary),
            ),
        ],
      ),
    );
  }
}
