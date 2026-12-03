import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/theme/status_style.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/features/dashboard/domain/management_dashboard.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';

/// Title of a block on the overview.
class SectionTitle extends StatelessWidget {
  const SectionTitle(this.text, {this.icon, super.key});

  final String text;
  final IconData? icon;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 24, bottom: 8),
    child: Semantics(
      header: true,
      child: Row(
        children: [
          if (icon != null) ...[
            Icon(icon, color: AtolColors.blue),
            const SizedBox(width: 8),
          ],
          Expanded(
            child: Text(text, style: Theme.of(context).textTheme.titleLarge),
          ),
        ],
      ),
    ),
  );
}

String _kpiLabel(AppLocalizations l, String id) => switch (id) {
  'open_enquiries' => l.kpi_open_enquiries,
  'open_placements' => l.kpi_open_placements,
  'enquiries_received' => l.kpi_enquiries_received,
  'enquiry_conversion' => l.kpi_enquiry_conversion,
  'placement_success' => l.kpi_placement_success,
  _ => id,
};

IconData _kpiIcon(String id) => switch (id) {
  'open_enquiries' => Icons.help_outline,
  'open_placements' => Icons.local_shipping_outlined,
  'enquiries_received' => Icons.move_to_inbox_outlined,
  'enquiry_conversion' => Icons.swap_horiz,
  'placement_success' => Icons.task_alt,
  _ => Icons.analytics_outlined,
};

/// Tiles shown on the overview, in this order; unknown tiles are ignored.
const kpiOrder = [
  'open_enquiries',
  'open_placements',
  'enquiries_received',
  'enquiry_conversion',
  'placement_success',
];

String formatTileValue(AppLocalizations l, DashTile t, {required bool hindi}) {
  final v = t.value;
  if (v == null) return '-';
  return switch (t.unit) {
    'pct' => l.kpi_pct(v.toStringAsFixed(1).replaceFirst(RegExp(r'\.0$'), '')),
    'paise' => Inr.compactPaise(v.round(), hindi: hindi),
    _ => Inr.count(v),
  };
}

/// Two-column grid of KPI tiles.
class KpiGrid extends StatelessWidget {
  const KpiGrid({required this.tiles, super.key});

  final List<DashTile> tiles;

  @override
  Widget build(BuildContext context) {
    final shown = [
      for (final id in kpiOrder) ...tiles.where((t) => t.id == id),
    ];
    return LayoutBuilder(
      builder: (context, c) {
        final w = (c.maxWidth - 12) / 2;
        return Wrap(
          spacing: 12,
          runSpacing: 12,
          children: [
            for (final t in shown)
              SizedBox(
                width: w,
                child: KpiTile(tile: t),
              ),
          ],
        );
      },
    );
  }
}

class KpiTile extends StatelessWidget {
  const KpiTile({required this.tile, super.key});

  final DashTile tile;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final hindi = Localizations.localeOf(context).languageCode == 'hi';
    final value = formatTileValue(l, tile, hindi: hindi);
    final label = _kpiLabel(l, tile.id);
    final mark = tile.target;
    final targetText = mark == null || mark.status == 'NONE'
        ? null
        : (mark.met ? l.kpi_on_target : l.kpi_below_target);
    return Semantics(
      container: true,
      label: '$label: $value${targetText == null ? '' : ', $targetText'}',
      excludeSemantics: true,
      child: Card(
        margin: EdgeInsets.zero,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(_kpiIcon(tile.id), color: AtolColors.blue, size: 28),
              const SizedBox(height: 8),
              Text(
                value,
                style: t.headlineMedium?.copyWith(fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 4),
              Text(label, style: t.bodyMedium),
              if (targetText != null) ...[
                const SizedBox(height: 8),
                _TargetChip(met: mark!.met, text: targetText),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _TargetChip extends StatelessWidget {
  const _TargetChip({required this.met, required this.text});

  final bool met;
  final String text;

  @override
  Widget build(BuildContext context) {
    final c = met ? StatusColor.green : StatusColor.red;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: c.tint,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: c.solid),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            met ? Icons.check_circle : Icons.arrow_downward,
            size: 18,
            color: c.solid,
          ),
          const SizedBox(width: 4),
          Flexible(
            child: Text(
              text,
              style: Theme.of(context).textTheme.labelMedium?.copyWith(
                color: c.text,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// One horizontal bar: label and count above, a bar scaled to [max] below.
/// The colour never carries the meaning alone: [icon] and the label do.
class _Bar extends StatelessWidget {
  const _Bar({
    required this.label,
    required this.count,
    required this.max,
    required this.color,
    required this.icon,
  });

  final String label;
  final int count;
  final int max;
  final StatusColor color;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final fraction = max <= 0 ? 0.0 : (count / max).clamp(0.0, 1.0);
    return Semantics(
      container: true,
      label: '$label: ${Inr.count(count)}',
      excludeSemantics: true,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 6),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(icon, size: 20, color: color.solid),
                const SizedBox(width: 8),
                Expanded(child: Text(label, style: t.bodyMedium)),
                const SizedBox(width: 8),
                Text(
                  Inr.count(count),
                  style: t.titleMedium?.copyWith(fontWeight: FontWeight.w700),
                ),
              ],
            ),
            const SizedBox(height: 4),
            ClipRRect(
              borderRadius: BorderRadius.circular(6),
              child: Stack(
                children: [
                  Container(height: 12, color: AtolColors.neutralTint),
                  FractionallySizedBox(
                    widthFactor: fraction,
                    child: Container(height: 12, color: color.solid),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Enquiry funnel: received, rate sent in time, rate not updated, converted.
class EnquiryFunnelBars extends StatelessWidget {
  const EnquiryFunnelBars({required this.funnel, super.key});

  final EnquiryFunnel funnel;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final max = funnel.received;
    ({String label, StatusColor color, IconData icon})? spec(String key) =>
        switch (key) {
          'received' => (
            label: l.funnel_received,
            color: StatusColor.blue,
            icon: Icons.move_to_inbox_outlined,
          ),
          'goodRate' => (
            label: l.funnel_good_rate,
            color: StatusColor.teal,
            icon: Icons.currency_rupee,
          ),
          'rateSentInTime' => (
            label: l.funnel_rate_in_time,
            color: StatusColor.green,
            icon: Icons.schedule,
          ),
          'rateNotUpdated' => (
            label: l.funnel_rate_not_updated,
            color: StatusColor.red,
            icon: Icons.error_outline,
          ),
          'converted' => (
            label: l.funnel_converted,
            color: StatusColor.green,
            icon: Icons.check_circle_outline,
          ),
          _ => null,
        };
    return Column(
      children: [
        for (final s in funnel.stages)
          if (spec(s.key) case final sp?)
            _Bar(
              label: sp.label,
              count: s.count,
              max: max,
              color: sp.color,
              icon: sp.icon,
            ),
      ],
    );
  }
}

/// Placement funnel: requested, placed, partly placed, failed, still open.
class PlacementFunnelBars extends StatelessWidget {
  const PlacementFunnelBars({required this.funnel, super.key});

  final PlacementFunnel funnel;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final max = funnel.requested;
    ({String label, StatusColor color, IconData icon})? spec(String key) =>
        switch (key) {
          'requested' => (
            label: l.funnel_requested,
            color: StatusColor.blue,
            icon: Icons.local_shipping_outlined,
          ),
          'placed' => (
            label: l.funnel_placed,
            color: StatusColor.green,
            icon: Icons.check_circle_outline,
          ),
          'partial' => (
            label: l.funnel_partial,
            color: StatusColor.amber,
            icon: Icons.timelapse,
          ),
          'failed' => (
            label: l.funnel_failed,
            color: StatusColor.red,
            icon: Icons.cancel_outlined,
          ),
          'open' => (
            label: l.funnel_open,
            color: StatusColor.grey,
            icon: Icons.hourglass_empty,
          ),
          _ => null,
        };
    return Column(
      children: [
        for (final s in funnel.bars)
          if (spec(s.key) case final sp?)
            _Bar(
              label: sp.label,
              count: s.count,
              max: max,
              color: sp.color,
              icon: sp.icon,
            ),
      ],
    );
  }
}
