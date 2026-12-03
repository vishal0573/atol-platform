import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/features/quotes/domain/quote_models.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';

/// How many vehicles can be given: minus, the number, plus (48dp buttons).
class QuantityStepper extends StatelessWidget {
  const QuantityStepper({
    required this.value,
    required this.max,
    required this.onChanged,
    this.enabled = true,
    super.key,
  });

  final int value;
  final int max;
  final ValueChanged<int> onChanged;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(l.quote_qty_label, style: t.titleMedium),
        const SizedBox(height: 8),
        Row(
          children: [
            IconButton.filledTonal(
              tooltip: l.quote_qty_less,
              constraints: const BoxConstraints(minWidth: 56, minHeight: 56),
              icon: const Icon(Icons.remove),
              onPressed: enabled && value > 1
                  ? () => onChanged(value - 1)
                  : null,
            ),
            Expanded(
              child: Semantics(
                liveRegion: true,
                child: Text(
                  '$value',
                  textAlign: TextAlign.center,
                  style: t.headlineMedium?.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ),
            IconButton.filledTonal(
              tooltip: l.quote_qty_more,
              constraints: const BoxConstraints(minWidth: 56, minHeight: 56),
              icon: const Icon(Icons.add),
              onPressed: enabled && value < max
                  ? () => onChanged(value + 1)
                  : null,
            ),
          ],
        ),
      ],
    );
  }
}

/// Now or later; later asks for a date and a time.
class AvailabilityPicker extends StatelessWidget {
  const AvailabilityPicker({
    required this.value,
    required this.at,
    required this.onValue,
    required this.onAt,
    this.error,
    this.enabled = true,
    super.key,
  });

  final QuoteAvailability value;
  final DateTime? at;
  final ValueChanged<QuoteAvailability> onValue;
  final ValueChanged<DateTime> onAt;
  final String? error;
  final bool enabled;

  Future<void> _pickDate(BuildContext context) async {
    final now = DateTime.now();
    final d = await showDatePicker(
      context: context,
      initialDate: at ?? now,
      firstDate: DateTime(now.year, now.month, now.day),
      lastDate: now.add(const Duration(days: 365)),
    );
    if (d == null) return;
    final base = at ?? DateTime(d.year, d.month, d.day, 9);
    onAt(DateTime(d.year, d.month, d.day, base.hour, base.minute));
  }

  Future<void> _pickTime(BuildContext context) async {
    final base = at ?? DateTime.now();
    final tm = await showTimePicker(
      context: context,
      initialTime: TimeOfDay(hour: base.hour, minute: base.minute),
    );
    if (tm == null) return;
    onAt(DateTime(base.year, base.month, base.day, tm.hour, tm.minute));
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(l.quote_availability_label, style: t.titleMedium),
        const SizedBox(height: 8),
        SegmentedButton<String>(
          segments: [
            ButtonSegment(
              value: QuoteAvailability.now.api,
              icon: const Icon(Icons.bolt),
              label: Text(l.quote_avail_now),
            ),
            ButtonSegment(
              value: QuoteAvailability.fromDate.api,
              icon: const Icon(Icons.event),
              label: Text(l.quote_avail_later),
            ),
          ],
          selected: {value.api},
          onSelectionChanged: enabled
              ? (s) => onValue(QuoteAvailability.parse(s.first))
              : null,
        ),
        if (value == QuoteAvailability.fromDate) ...[
          const SizedBox(height: 12),
          OutlinedButton.icon(
            icon: const Icon(Icons.calendar_month),
            style: OutlinedButton.styleFrom(
              minimumSize: const Size.fromHeight(56),
            ),
            onPressed: enabled ? () => _pickDate(context) : null,
            label: Text(
              at == null ? l.quote_avail_date : AtolDates.date(at!),
            ),
          ),
          const SizedBox(height: 8),
          OutlinedButton.icon(
            icon: const Icon(Icons.schedule),
            style: OutlinedButton.styleFrom(
              minimumSize: const Size.fromHeight(56),
            ),
            onPressed: enabled ? () => _pickTime(context) : null,
            label: Text(
              at == null ? l.quote_avail_time : AtolDates.timeOf(context, at!),
            ),
          ),
          if (error != null)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text(
                error!,
                style: t.bodyMedium?.copyWith(color: AtolColors.danger),
              ),
            ),
        ],
      ],
    );
  }
}

/// Inline error / warning box: icon, text and a colour (never colour alone).
class InlineNotice extends StatelessWidget {
  const InlineNotice({
    required this.text,
    this.icon = Icons.error_outline,
    this.warning = false,
    this.action,
    super.key,
  });

  final String text;
  final IconData icon;
  final bool warning;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final color = warning ? AtolColors.warningText : AtolColors.danger;
    return Semantics(
      liveRegion: true,
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: warning ? AtolColors.warningTint : AtolColors.dangerTint,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: warning ? AtolColors.warning : color),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(icon, color: color),
                const SizedBox(width: 12),
                Expanded(child: Text(text)),
              ],
            ),
            if (action != null) ...[const SizedBox(height: 8), action!],
          ],
        ),
      ),
    );
  }
}

/// Asks "Send?" with the values restated (P-QUO-03).
Future<bool> confirmDialog(
  BuildContext context, {
  required String title,
  required String body,
  required String yes,
  String? no,
}) async {
  final l = AppLocalizations.of(context);
  final r = await showDialog<bool>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: Text(title),
      content: Text(body),
      actions: [
        TextButton(
          style: TextButton.styleFrom(minimumSize: const Size(64, 48)),
          onPressed: () => Navigator.pop(ctx, false),
          child: Text(no ?? l.common_back),
        ),
        TextButton(
          style: TextButton.styleFrom(minimumSize: const Size(64, 48)),
          onPressed: () => Navigator.pop(ctx, true),
          child: Text(yes),
        ),
      ],
    ),
  );
  return r ?? false;
}
