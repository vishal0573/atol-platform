import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/features/fleet/data/fleet_repository.dart';
import 'package:atol_mobile/features/fleet/domain/fleet_vehicle.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final fleetRepositoryProvider = Provider<FleetRepository>(
  (ref) => FleetRepository(
    dio: ref.watch(dioProvider),
    cache: ref.watch(jsonCacheProvider),
    submitter: ref.watch(outboxSubmitterProvider),
  ),
);

final FutureProvider<Cached<List<FleetVehicle>>> fleetBoardProvider =
    FutureProvider.autoDispose<Cached<List<FleetVehicle>>>(
      (ref) => ref.watch(fleetRepositoryProvider).board(),
    );
