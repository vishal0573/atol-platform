import 'package:atol_mobile/core/data/api_support.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/data/outbox_submitter.dart';
import 'package:atol_mobile/features/requirements/domain/vendor_requirement.dart';
import 'package:dio/dio.dart';

/// Partner app: requirements sent to this vendor (ATOL-319). The server
/// hides the client, client rate and other vendors; nothing here asks for
/// them. Lists and details are cached for offline viewing; the two writes
/// (vehicle + driver, decline) go through the outbox.
class VendorRequirementsRepository {
  VendorRequirementsRepository({
    required this.dio,
    required this.cache,
    required this.submitter,
  });

  final Dio dio;
  final JsonCacheStore cache;
  final OutboxSubmitter submitter;

  static const listCacheKey = 'vendor_requirements:open';
  static String detailCacheKey(String kind, String id) =>
      'vendor_requirement:$kind:$id';

  static String linePath(String placementId, int lineNo) =>
      '/vendor/requirements/placement/$placementId/allocations/$lineNo';

  Future<Cached<List<VendorRequirementSummary>>> list() => cache.fetch(
    key: listCacheKey,
    load: () => guardApi(() async {
      final res = await dio.get<dynamic>(
        '/vendor/requirements',
        queryParameters: {'open': true, 'pageSize': 50},
      );
      return res.data;
    }),
    parse: (json) => [
      for (final m in asJsonList(json)) VendorRequirementSummary.fromJson(m),
    ],
  );

  /// [kind] is `enquiry` or `placement`.
  Future<Cached<VendorRequirementDetail>> detail(String kind, String id) =>
      cache.fetch(
        key: detailCacheKey(kind, id),
        load: () => guardApi(() async {
          final res = await dio.get<dynamic>('/vendor/requirements/$kind/$id');
          return res.data;
        }),
        parse: (json) => VendorRequirementDetail.fromJson(asJsonMap(json)),
      );

  /// A rejected earlier try is dropped so the corrected one replaces it.
  Future<void> _dropFailed(String path) async {
    final outbox = submitter.outbox;
    for (final e in await outbox.failed()) {
      if (e.path == path) await outbox.discard(e.id);
    }
  }

  /// Vehicle and driver for my SELECTED line.
  Future<SubmitResult> addVehicle({
    required String placementId,
    required int lineNo,
    required String vehicleRegNo,
    required String driverName,
    required String driverMobile,
  }) async {
    final path = linePath(placementId, lineNo);
    await _dropFailed(path);
    return await submitter.submit(
      method: 'PATCH',
      path: path,
      body: {
        'vehicleRegNo': vehicleRegNo,
        'driverName': driverName,
        'driverMobile': driverMobile,
      },
    );
  }

  Future<SubmitResult> decline({
    required String placementId,
    required int lineNo,
  }) async {
    final path = '${linePath(placementId, lineNo)}/decline';
    await _dropFailed(path);
    return await submitter.submit(method: 'POST', path: path);
  }
}
