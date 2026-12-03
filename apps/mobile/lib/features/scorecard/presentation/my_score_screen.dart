import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/cached_async_view.dart';
import 'package:atol_mobile/core/widgets/info_row.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/features/scorecard/data/scorecard_providers.dart';
import 'package:atol_mobile/features/scorecard/domain/scorecard_models.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// "5 min", "2 hr 10 min", "40 sec": how long a partner usually takes to send
/// the first rate (`medianResponseSec`).
String quoteSpeedText(AppLocalizations l, double seconds) {
  final s = seconds.round();
  if (s < 60) return l.score_time_sec(s);
  final minutes = (s / 60).round();
  if (minutes < 60) return l.score_time_min(minutes);
  return l.score_time_hr(minutes ~/ 60, minutes % 60);
}

String _pct(AppLocalizations l, double? v) =>
    v == null ? l.score_not_available : l.score_percent(_oneDecimal(v));

String _oneDecimal(double v) {
  final s = v.toStringAsFixed(1);
  return s.endsWith('.0') ? s.substring(0, s.length - 2) : s;
}

/// Partner: own score, rank and quote speed for this month (ATOL-604,
/// P-PRF-02). One number first (the score ring), then rank, then speed.
class MyScoreScreen extends ConsumerWidget {
  const MyScoreScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    return Scaffold(
      appBar: AtolAppBar(title: l.score_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: CachedAsyncView<MyScore>(
              value: ref.watch(myScoreProvider),
              onRefresh: () async {
                ref.invalidate(myScoreProvider);
                try {
                  await ref.read(myScoreProvider.future);
                } on Object {
                  // The screen shows its own error state.
                }
              },
              builder: (context, s) => MyScoreBody(score: s),
            ),
          ),
        ],
      ),
    );
  }
}

class MyScoreBody extends StatelessWidget {
  const MyScoreBody({required this.score, super.key});

  final MyScore score;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final speed = score.medianResponseSec;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(l.score_this_month, style: t.titleMedium),
        const SizedBox(height: 12),
        _ScoreRing(score: score.score),
        const SizedBox(height: 16),
        _BigFact(
          icon: Icons.emoji_events_outlined,
          title: l.score_rank_label,
          value: score.rank == null
              ? l.score_not_ranked
              : l.score_rank_value(score.rank!),
          hint: score.rank == null ? l.score_not_ranked_hint : null,
        ),
        const SizedBox(height: 12),
        _BigFact(
          icon: Icons.timer_outlined,
          title: l.score_speed_title,
          value: speed == null
              ? l.score_speed_none
              : l.score_speed_value(quoteSpeedText(l, speed)),
        ),
        const SizedBox(height: 8),
        InfoRow(
          icon: Icons.request_quote_outlined,
          label: l.score_quoted_label,
          value: _pct(l, score.quotedPct),
        ),
        InfoRow(
          icon: Icons.verified_outlined,
          label: l.score_reliability_label,
          value: _pct(l, score.reliabilityPct),
        ),
        InfoRow(
          icon: Icons.local_shipping_outlined,
          label: l.score_trips_label,
          value: Inr.count(score.trips),
        ),
        if (score.asOf != null)
          Padding(
            padding: const EdgeInsets.only(top: 4, bottom: 8),
            child: Text(
              l.score_updated(
                '${AtolDates.date(score.asOf!)} '
                '${AtolDates.timeOf(context, score.asOf!)}',
              ),
              style: t.bodySmall?.copyWith(color: AtolColors.textSecondary),
            ),
          ),
        Row(
          children: [
            const Icon(
              Icons.lightbulb_outline,
              color: AtolColors.limeText,
              size: 24,
            ),
            const SizedBox(width: 8),
            Expanded(child: Text(l.score_tip, style: t.bodyMedium)),
          ],
        ),
        const SizedBox(height: 16),
        BigButton(
          label: l.score_see_leaderboard,
          icon: Icons.leaderboard_outlined,
          onPressed: () => context.push(Routes.leaderboard),
        ),
      ],
    );
  }
}

class _ScoreRing extends StatelessWidget {
  const _ScoreRing({required this.score});

  final double? score;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final s = score;
    final shown = s == null ? l.score_not_available : _oneDecimal(s);
    return Semantics(
      container: true,
      label: s == null
          ? '${l.score_title}: $shown'
          : '${l.score_title}: $shown ${l.score_out_of}',
      excludeSemantics: true,
      child: Center(
        child: SizedBox.square(
          dimension: 168,
          child: Stack(
            alignment: Alignment.center,
            children: [
              SizedBox.expand(
                child: CircularProgressIndicator(
                  value: s == null ? 0 : (s / 100).clamp(0, 1),
                  strokeWidth: 14,
                  backgroundColor: AtolColors.blue100,
                  color: AtolColors.blue,
                ),
              ),
              Padding(
                padding: const EdgeInsets.all(28),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Flexible(
                      child: FittedBox(
                        fit: BoxFit.scaleDown,
                        child: Text(
                          shown,
                          style: t.displaySmall?.copyWith(
                            fontWeight: FontWeight.w700,
                          ),
                          textAlign: TextAlign.center,
                        ),
                      ),
                    ),
                    if (s != null)
                      Flexible(
                        child: FittedBox(
                          fit: BoxFit.scaleDown,
                          child: Text(l.score_out_of, style: t.bodySmall),
                        ),
                      ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _BigFact extends StatelessWidget {
  const _BigFact({
    required this.icon,
    required this.title,
    required this.value,
    this.hint,
  });

  final IconData icon;
  final String title;
  final String value;
  final String? hint;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Semantics(
      container: true,
      label: '$title: $value${hint == null ? '' : '. $hint'}',
      excludeSemantics: true,
      child: Card(
        margin: EdgeInsets.zero,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(icon, size: 36, color: AtolColors.blue),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: t.bodySmall?.copyWith(
                        color: AtolColors.textSecondary,
                      ),
                    ),
                    Text(value, style: t.titleLarge),
                    if (hint != null) ...[
                      const SizedBox(height: 4),
                      Text(hint!, style: t.bodyMedium),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
