import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/features/dashboard/data/dashboard_repository.dart';
import 'package:atol_mobile/features/dashboard/domain/management_dashboard.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final dashboardRepositoryProvider = Provider<DashboardRepository>(
  (ref) => DashboardRepository(
    dio: ref.watch(dioProvider),
    cache: ref.watch(jsonCacheProvider),
  ),
);

final FutureProvider<Cached<ManagementDashboard>> managementDashboardProvider =
    FutureProvider.autoDispose<Cached<ManagementDashboard>>(
      (ref) => ref.watch(dashboardRepositoryProvider).managementApp(),
    );
