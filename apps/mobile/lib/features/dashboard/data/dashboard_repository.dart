import 'package:atol_mobile/core/data/api_support.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/features/dashboard/domain/management_dashboard.dart';
import 'package:dio/dio.dart';

/// Management overview (ATOL-519): one call, saved on the phone so the
/// last figures are readable offline (with their "last updated" time).
class DashboardRepository {
  DashboardRepository({required this.dio, required this.cache});

  final Dio dio;
  final JsonCacheStore cache;

  static const cacheKey = 'dashboard:management-app';

  Future<Cached<ManagementDashboard>> managementApp() => cache.fetch(
    key: cacheKey,
    load: () => guardApi(
      () async => (await dio.get<dynamic>('/dashboards/management-app')).data,
    ),
    parse: (j) => ManagementDashboard.fromJson(asJsonMap(j)),
  );
}
