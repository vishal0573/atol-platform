import 'package:atol_mobile/core/data/api_support.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/data/outbox_submitter.dart';
import 'package:atol_mobile/features/fleet/domain/fleet_vehicle.dart';
import 'package:dio/dio.dart';

/// Own-fleet availability (ATOL-307): board and a one-call status change.
class FleetRepository {
  FleetRepository({
    required this.dio,
    required this.cache,
    required this.submitter,
  });

  final Dio dio;
  final JsonCacheStore cache;
  final OutboxSubmitter submitter;

  static String statusPath(String vehicleId) => '/fleet/own/$vehicleId/status';

  /// Vehicle id from an outbox path, or null when it is not a status write.
  static String? vehicleIdOf(String path) {
    final m = RegExp(r'^/fleet/own/([^/]+)/status$').firstMatch(path);
    return m?.group(1);
  }

  Future<Cached<List<FleetVehicle>>> board() => cache.fetch(
    key: 'fleet:own',
    load: () => guardApi(
      () async => (await dio.get<dynamic>(
        '/fleet/own',
        queryParameters: {'pageSize': 100},
      )).data,
    ),
    parse: (j) => asJsonList(j).map(FleetVehicle.fromJson).toList(),
  );

  /// Local-first status change; queued when offline (shows "Not sent").
  Future<SubmitResult> setStatus(String vehicleId, FleetStatus status) =>
      submitter.submit(
        method: 'POST',
        path: statusPath(vehicleId),
        body: {'status': status.api},
      );
}
