import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/features/briefing/data/briefing_repository.dart';
import 'package:atol_mobile/features/briefing/domain/briefing.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final briefingRepositoryProvider = Provider<BriefingRepository>(
  (ref) => BriefingRepository(
    dio: ref.watch(dioProvider),
    cache: ref.watch(jsonCacheProvider),
  ),
);

final FutureProvider<Cached<Briefing?>> briefingProvider =
    FutureProvider.autoDispose<Cached<Briefing?>>(
      (ref) => ref.watch(briefingRepositoryProvider).today(),
    );
