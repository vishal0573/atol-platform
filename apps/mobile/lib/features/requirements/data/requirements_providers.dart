import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/features/requirements/data/vendor_requirements_repository.dart';
import 'package:atol_mobile/features/requirements/domain/vendor_requirement.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final vendorRequirementsRepositoryProvider =
    Provider<VendorRequirementsRepository>(
      (ref) => VendorRequirementsRepository(
        dio: ref.watch(dioProvider),
        cache: ref.watch(jsonCacheProvider),
        submitter: ref.watch(outboxSubmitterProvider),
      ),
    );

final FutureProvider<Cached<List<VendorRequirementSummary>>>
vendorRequirementsProvider =
    FutureProvider.autoDispose<Cached<List<VendorRequirementSummary>>>(
      (ref) => ref.watch(vendorRequirementsRepositoryProvider).list(),
    );

/// Family key: `kind` is `enquiry` or `placement`.
// ignore: specify_nonobvious_property_types
final vendorRequirementDetailProvider = FutureProvider.autoDispose
    .family<Cached<VendorRequirementDetail>, ({String kind, String id})>(
      (ref, key) => ref
          .watch(vendorRequirementsRepositoryProvider)
          .detail(key.kind, key.id),
    );
