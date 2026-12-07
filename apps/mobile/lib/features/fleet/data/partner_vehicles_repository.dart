import 'package:atol_mobile/core/data/api_support.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/data/outbox_submitter.dart';
import 'package:atol_mobile/features/fleet/domain/partner_vehicle.dart';
import 'package:dio/dio.dart';

/// "My vehicles" of a partner (US-M21-04). The list is saved on the phone;
/// a change goes through the outbox, so it is kept and shows "Not sent" when
/// there is no network.
class PartnerVehiclesRepository {
  PartnerVehiclesRepository({
    required this.dio,
    required this.cache,
    required this.submitter,
  });

  final Dio dio;
  final JsonCacheStore cache;
  final OutboxSubmitter submitter;

  static String availabilityPath(String vehicleId) =>
      '/vendor/vehicles/$vehicleId/availability';

  /// Vehicle id from an outbox path, or null when it is not an availability write.
  static String? vehicleIdOf(String path) => RegExp(
    r'^/vendor/vehicles/([^/]+)/availability$',
  ).firstMatch(path)?.group(1);

  Future<Cached<List<PartnerVehicle>>> list() => cache.fetch(
    key: 'vendor:vehicles',
    load: () => guardApi(
      () => fetchAllPages(
        (page) async => (await dio.get<dynamic>(
          '/vendor/vehicles',
          queryParameters: {'page': page, 'pageSize': 100},
        )).data,
      ),
    ),
    parse: (j) => asJsonList(j).map(PartnerVehicle.fromJson).toList(),
  );

  /// Free from [from] at the place of [pin] (6 digits; the server adds the city).
  Future<SubmitResult> markFree(
    String vehicleId, {
    required String pin,
    required DateTime from,
  }) => submitter.submit(
    method: 'POST',
    path: availabilityPath(vehicleId),
    body: {
      'available': true,
      'pin': pin,
      'availableFrom': from.toUtc().toIso8601String(),
    },
  );

  Future<SubmitResult> markNotAvailable(String vehicleId) => submitter.submit(
    method: 'POST',
    path: availabilityPath(vehicleId),
    body: {'available': false},
  );
}
