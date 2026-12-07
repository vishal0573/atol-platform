import 'package:atol_mobile/core/data/api_support.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/data/outbox_submitter.dart';
import 'package:atol_mobile/features/enquiries/domain/pick_option.dart';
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

  /// `POST` here adds a vehicle; the same path in the outbox is an add.
  static const addPath = '/vendor/vehicles';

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

extension PartnerVehicleAdd on PartnerVehiclesRepository {
  /// Vehicle types for the picker. Saved on the phone, so the picker works
  /// offline with the last list.
  Future<List<PickOption>> vehicleTypes(String q) async {
    final all = await cache.fetch(
      key: 'vendor:vehicle-types',
      load: () => guardApi(
        () async => (await dio.get<dynamic>('/vendor/vehicles/types')).data,
      ),
      parse: (j) => [
        for (final m in asJsonList(j))
          PickOption(
            id: m['id'] as String,
            label: asString(m['name']) ?? '',
            subtitle: asString(m['category']),
          ),
      ],
    );
    final needle = q.trim().toLowerCase();
    return needle.isEmpty
        ? all.value
        : [
            for (final o in all.value)
              if (o.label.toLowerCase().contains(needle)) o,
          ];
  }

  /// Add a vehicle I own. The number is sent as typed; the server removes
  /// spaces and hyphens and makes it upper case.
  Future<SubmitResult> addVehicle({
    required String regNo,
    required String vehicleTypeId,
  }) => submitter.submit(
    method: 'POST',
    path: PartnerVehiclesRepository.addPath,
    body: {'regNo': regNo, 'vehicleTypeId': vehicleTypeId},
  );
}
