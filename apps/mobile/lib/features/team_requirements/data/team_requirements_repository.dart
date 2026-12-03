import 'package:atol_mobile/core/data/api_support.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/features/team_requirements/domain/team_requirement.dart';
import 'package:dio/dio.dart';

/// Team app (ATOL-320, ATOL-313): own-branch placements and enquiries. The
/// server applies the data scope; the phone only asks for the first page.
class TeamRequirementsRepository {
  TeamRequirementsRepository({required this.dio, required this.cache});

  final Dio dio;
  final JsonCacheStore cache;

  static const Map<String, Object> _page = {
    'pageSize': 30,
    'sort': '-createdAt',
  };

  Future<Cached<List<TeamRequirement>>> enquiries() => cache.fetch(
    key: 'team:enquiries',
    load: () => guardApi(
      () async => (await dio.get<dynamic>(
        '/enquiries',
        queryParameters: _page,
      )).data,
    ),
    parse: (j) => asJsonList(j).map(TeamRequirement.fromEnquiry).toList(),
  );

  Future<Cached<List<TeamRequirement>>> placements() => cache.fetch(
    key: 'team:placements',
    load: () => guardApi(
      () async => (await dio.get<dynamic>(
        '/placements',
        queryParameters: _page,
      )).data,
    ),
    parse: (j) => asJsonList(j).map(TeamRequirement.fromPlacement).toList(),
  );

  /// Both lists merged, newest first. When only one list fails the other is
  /// still shown and [TeamRequirementsResult.partialFailure] is set. When both
  /// fail the (first) failure is thrown.
  Future<TeamRequirementsResult> all({bool enquiriesOnly = false}) async {
    Failure? failure;
    Future<Cached<List<TeamRequirement>>?> safe(
      Future<Cached<List<TeamRequirement>>> f,
    ) async {
      try {
        return await f;
      } on Failure catch (e) {
        failure ??= e;
        return null;
      }
    }

    final results = await Future.wait([
      safe(enquiries()),
      if (!enquiriesOnly) safe(placements()),
    ]);
    final ok = results.whereType<Cached<List<TeamRequirement>>>().toList();
    if (ok.isEmpty) throw failure!;
    final items = [for (final c in ok) ...c.value]
      ..sort(
        (a, b) => (b.sortAt ?? DateTime(2000)).compareTo(
          a.sortAt ?? DateTime(2000),
        ),
      );
    return TeamRequirementsResult(
      items: items,
      fromCache: ok.any((c) => c.fromCache),
      updatedAt: ok
          .map((c) => c.updatedAt)
          .whereType<DateTime>()
          .fold<DateTime?>(
            null,
            (a, b) => a == null || b.isBefore(a) ? b : a,
          ),
      partialFailure: ok.length != results.length,
    );
  }
}

class TeamRequirementsResult {
  const TeamRequirementsResult({
    required this.items,
    this.fromCache = false,
    this.updatedAt,
    this.partialFailure = false,
  });

  final List<TeamRequirement> items;
  final bool fromCache;
  final DateTime? updatedAt;
  final bool partialFailure;
}
