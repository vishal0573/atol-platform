import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/cached_async_view.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/features/scorecard/data/scorecard_providers.dart';
import 'package:atol_mobile/features/scorecard/domain/scorecard_models.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Partner: the monthly top ten brokers and "my place" (US-M23-05). No rates
/// and no client feedback are shown; the API sends neither.
class LeaderboardScreen extends ConsumerWidget {
  const LeaderboardScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    return Scaffold(
      appBar: AtolAppBar(title: l.leaderboard_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: CachedAsyncView<Leaderboard>(
              value: ref.watch(leaderboardProvider),
              onRefresh: () async {
                ref.invalidate(leaderboardProvider);
                try {
                  await ref.read(leaderboardProvider.future);
                } on Object {
                  // The screen shows its own error state.
                }
              },
              builder: (context, b) => LeaderboardBody(board: b),
            ),
          ),
        ],
      ),
    );
  }
}

class LeaderboardBody extends StatelessWidget {
  const LeaderboardBody({required this.board, super.key});

  final Leaderboard board;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (board.month.isNotEmpty)
          Text(l.leaderboard_month(board.month), style: t.titleMedium),
        const SizedBox(height: 12),
        if (board.hasOwn) _OwnCard(board: board),
        if (board.top.isEmpty)
          SizedBox(
            height: 320,
            child: EmptyView(
              title: l.leaderboard_empty_title,
              body: l.leaderboard_empty_body,
              icon: Icons.leaderboard_outlined,
            ),
          )
        else
          for (final r in board.top)
            _RowCard(row: r, mine: r.vendorId == board.ownVendorId),
        if (board.notRankedCount > 0)
          Padding(
            padding: const EdgeInsets.only(top: 12),
            child: Text(
              l.leaderboard_not_ranked_count(board.notRankedCount),
              style: t.bodyMedium?.copyWith(color: AtolColors.textSecondary),
            ),
          ),
      ],
    );
  }
}

class _OwnCard extends StatelessWidget {
  const _OwnCard({required this.board});

  final Leaderboard board;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final ranked = board.ownRanked && board.ownRank != null;
    final text = ranked
        ? l.leaderboard_own_ranked(board.ownRank!)
        : l.leaderboard_own_not_ranked(board.ownTrips, board.minTrips);
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Semantics(
        container: true,
        label: text,
        excludeSemantics: true,
        child: Card(
          margin: EdgeInsets.zero,
          color: ranked ? AtolColors.successTint : AtolColors.neutralTint,
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Row(
              children: [
                Icon(
                  ranked ? Icons.emoji_events : Icons.hourglass_empty,
                  size: 36,
                  color: ranked ? AtolColors.success : AtolColors.neutral,
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Text(
                    text,
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _RowCard extends StatelessWidget {
  const _RowCard({required this.row, required this.mine});

  final LeaderRow row;
  final bool mine;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final score = row.score == null
        ? null
        : l.leaderboard_points(_one(row.score!));
    final line = [?score, l.leaderboard_trips(row.trips)].join('  |  ');
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Semantics(
        container: true,
        label:
            '${row.rank ?? ''} ${row.firm}'
            '${mine ? ', ${l.leaderboard_you}' : ''}. $line',
        excludeSemantics: true,
        child: Card(
          margin: EdgeInsets.zero,
          shape: mine
              ? RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                  side: const BorderSide(color: AtolColors.blue, width: 2),
                )
              : null,
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Row(
              children: [
                SizedBox(
                  width: 48,
                  child: Text(
                    '${row.rank ?? '-'}',
                    style: t.headlineSmall?.copyWith(
                      color: AtolColors.blue,
                      fontWeight: FontWeight.w700,
                    ),
                    textAlign: TextAlign.center,
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(row.firm, style: t.titleMedium),
                      Text(
                        line,
                        style: t.bodyMedium?.copyWith(
                          color: AtolColors.textSecondary,
                        ),
                      ),
                      if (mine)
                        Row(
                          children: [
                            const Icon(
                              Icons.person,
                              size: 20,
                              color: AtolColors.blue,
                            ),
                            const SizedBox(width: 4),
                            Text(l.leaderboard_you, style: t.labelLarge),
                          ],
                        ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  static String _one(double v) {
    final s = Inr.count(double.parse(v.toStringAsFixed(1)));
    return s;
  }
}
