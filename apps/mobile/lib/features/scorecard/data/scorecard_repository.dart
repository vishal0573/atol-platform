import 'package:atol_mobile/core/data/api_support.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/features/scorecard/domain/scorecard_models.dart';
import 'package:dio/dio.dart';

/// Partner scorecard (ATOL-604) and the vendor leaderboard (ATOL-615 API).
/// Both are saved on the phone, so the last answer shows when offline.
class ScorecardRepository {
  ScorecardRepository({required this.dio, required this.cache});

  final Dio dio;
  final JsonCacheStore cache;

  Future<Cached<MyScore>> mine() => cache.fetch(
    key: 'scorecard:me',
    load: () =>
        guardApi(() async => (await dio.get<dynamic>('/scorecards/me')).data),
    parse: (j) => MyScore.fromJson(asJsonMap(j)),
  );

  Future<Cached<Leaderboard>> leaderboard() => cache.fetch(
    key: 'leaderboard:vendors',
    load: () => guardApi(
      () async => (await dio.get<dynamic>('/leaderboard/vendors')).data,
    ),
    parse: (j) => Leaderboard.fromJson(asJsonMap(j)),
  );
}
