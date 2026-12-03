import 'package:atol_mobile/core/data/api_support.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/features/geo/domain/map_points.dart';
import 'package:dio/dio.dart';

/// Map data of the Team app (ATOL-631): vendors and open requirements with
/// coordinates inside the user's data scope. Saved for offline viewing.
class MapRepository {
  MapRepository({required this.dio, required this.cache});

  final Dio dio;
  final JsonCacheStore cache;

  Future<Cached<MapPoints>> points() => cache.fetch(
    key: 'geo:map-points',
    load: () => guardApi(
      () async => (await dio.get<dynamic>(
        '/geo/map-points',
        queryParameters: {'kind': 'all', 'limit': 500},
      )).data,
    ),
    parse: MapPoints.fromJson,
  );
}
