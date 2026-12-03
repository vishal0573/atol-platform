import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';

/// "Saved data, last updated 03-Dec 10:30 am" shown when a list or detail
/// comes from the phone because the network is not reachable.
class LastUpdatedNote extends StatelessWidget {
  const LastUpdatedNote({required this.updatedAt, super.key});

  final DateTime? updatedAt;

  @override
  Widget build(BuildContext context) {
    final at = updatedAt;
    if (at == null) return const SizedBox.shrink();
    final text = AppLocalizations.of(context).state_last_updated(
      '${AtolDates.date(at)} ${AtolDates.timeOf(context, at)}',
    );
    return Semantics(
      container: true,
      label: text,
      excludeSemantics: true,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
        child: Row(
          children: [
            const Icon(Icons.history, size: 20, color: AtolColors.neutral),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                text,
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: AtolColors.textSecondary,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
