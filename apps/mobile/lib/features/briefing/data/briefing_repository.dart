import 'package:atol_mobile/core/data/api_support.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/features/briefing/domain/briefing.dart';
import 'package:dio/dio.dart';

/// Daily briefing (ATOL-514). The API answers `null` before the morning job
/// has run; then the app asks it to build today's briefing once (the server
/// falls back to a plain list of the same figures when AI is off, so this
/// never depends on AI). The last briefing is kept for offline reading.
class BriefingRepository {
  BriefingRepository({required this.dio, required this.cache});

  final Dio dio;
  final JsonCacheStore cache;

  static const cacheKey = 'briefing:today';

  /// The raw `{...}` row, or null when nothing exists yet.
  static Map<String, dynamic>? _row(Object? body) {
    final d = unwrapData(body);
    return d is Map ? d.cast<String, dynamic>() : null;
  }

  Future<Cached<Briefing?>> today() => cache.fetch(
    key: cacheKey,
    load: () => guardApi(() async {
      final got = _row((await dio.get<dynamic>('/ai/briefing')).data);
      if (got != null) return got;
      return _row((await dio.post<dynamic>('/ai/briefing')).data);
    }),
    parse: (j) {
      final row = _row(j);
      return row == null ? null : Briefing.fromJson(row);
    },
  );
}
