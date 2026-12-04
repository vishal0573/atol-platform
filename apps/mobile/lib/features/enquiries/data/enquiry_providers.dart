import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/features/enquiries/data/enquiry_repository.dart';
import 'package:atol_mobile/features/enquiries/domain/enquiry_template.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final enquiryRepositoryProvider = Provider<EnquiryRepository>(
  (ref) => EnquiryRepository(ref.watch(dioProvider)),
);

/// Past enquiries for "Copy previous": fresh when online, the last saved list
/// offline.
final FutureProvider<Cached<List<EnquiryTemplate>>> copyPreviousProvider =
    FutureProvider.autoDispose<Cached<List<EnquiryTemplate>>>(
      (ref) => ref
          .watch(enquiryRepositoryProvider)
          .recent(cache: ref.watch(jsonCacheProvider)),
    );
