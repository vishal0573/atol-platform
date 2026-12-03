import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/features/scorecard/data/scorecard_repository.dart';
import 'package:atol_mobile/features/scorecard/domain/scorecard_models.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final scorecardRepositoryProvider = Provider<ScorecardRepository>(
  (ref) => ScorecardRepository(
    dio: ref.watch(dioProvider),
    cache: ref.watch(jsonCacheProvider),
  ),
);

final FutureProvider<Cached<MyScore>> myScoreProvider =
    FutureProvider.autoDispose<Cached<MyScore>>(
      (ref) => ref.watch(scorecardRepositoryProvider).mine(),
    );

final FutureProvider<Cached<Leaderboard>> leaderboardProvider =
    FutureProvider.autoDispose<Cached<Leaderboard>>(
      (ref) => ref.watch(scorecardRepositoryProvider).leaderboard(),
    );
