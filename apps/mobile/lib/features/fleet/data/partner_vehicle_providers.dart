import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/features/fleet/data/partner_vehicles_repository.dart';
import 'package:atol_mobile/features/fleet/domain/partner_vehicle.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final partnerVehiclesRepositoryProvider = Provider<PartnerVehiclesRepository>(
  (ref) => PartnerVehiclesRepository(
    dio: ref.watch(dioProvider),
    cache: ref.watch(jsonCacheProvider),
    submitter: ref.watch(outboxSubmitterProvider),
  ),
);

final FutureProvider<Cached<List<PartnerVehicle>>> partnerVehiclesProvider =
    FutureProvider.autoDispose<Cached<List<PartnerVehicle>>>(
      (ref) => ref.watch(partnerVehiclesRepositoryProvider).list(),
    );
