import 'package:atol_mobile/core/data/api_support.dart';
import 'package:atol_mobile/core/errors/error_codes.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/features/enquiries/domain/pick_option.dart';
import 'package:atol_mobile/features/vendor_finder/domain/finder_models.dart';
import 'package:dio/dio.dart';

/// Vendor finder for the team app (ATOL-523). All calls need the network:
/// results are not saved on the phone (rates are confidential) and a number
/// is only revealed online, because every reveal is audited.
class FinderRepository {
  FinderRepository(this.dio);

  final Dio dio;

  /// `GET /lookups/routes?q=` as picker options ("Mumbai -> Delhi").
  Future<List<PickOption>> searchRoutes(String q) => guardApi(() async {
    final res = await dio.get<dynamic>(
      '/lookups/routes',
      queryParameters: {
        if (q.trim().isNotEmpty) 'q': q.trim(),
        'isActive': true,
        'pageSize': 30,
      },
    );
    return [
      for (final r in asJsonList(res.data))
        PickOption(id: r['id'] as String, label: asString(r['name']) ?? ''),
    ];
  });

  /// Past vendors ranked by lowest rate. A person without rate permission
  /// gets `FIELD_NOT_ALLOWED` for that ranking; the search is then repeated
  /// ranked by reliability score (rates are absent for them anyway).
  Future<FinderResult> search({
    required String routeId,
    required String vehicleTypeId,
    int months = 3,
    bool nearby = false,
  }) async {
    Future<FinderResult> run(String rank) => guardApi(() async {
      final res = await dio.get<dynamic>(
        '/analytics/vendor-finder',
        queryParameters: {
          'routeId': routeId,
          'vehicleTypeId': vehicleTypeId,
          'months': months,
          'rank': rank,
          'pageSize': 30,
          if (nearby) 'nearby': true,
        },
      );
      return FinderResult.fromBody(res.data);
    });
    try {
      return await run('lowest');
    } on Failure catch (f) {
      if (f.code == ErrorCodes.fieldNotAllowed) return await run('score');
      rethrow;
    }
  }

  /// Records the tap (audited) and returns the number. Call this before
  /// showing or dialling anything.
  Future<ContactReveal> reveal(
    String vendorId,
    ContactChannel channel, {
    String? routeId,
    String? vehicleTypeId,
  }) => guardApi(() async {
    final res = await dio.post<dynamic>(
      '/analytics/vendor-finder/$vendorId/contact',
      data: {
        'channel': channel == ContactChannel.call ? 'CALL' : 'WHATSAPP',
        'routeId': ?routeId,
        'vehicleTypeId': ?vehicleTypeId,
      },
    );
    return ContactReveal.fromJson(asJsonMap(res.data));
  });
}
