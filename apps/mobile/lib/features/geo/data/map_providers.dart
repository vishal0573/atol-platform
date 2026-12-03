import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/features/geo/data/map_repository.dart';
import 'package:atol_mobile/features/geo/domain/map_points.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final mapRepositoryProvider = Provider<MapRepository>(
  (ref) => MapRepository(
    dio: ref.watch(dioProvider),
    cache: ref.watch(jsonCacheProvider),
  ),
);

final FutureProvider<Cached<MapPoints>> mapPointsProvider =
    FutureProvider.autoDispose<Cached<MapPoints>>(
      (ref) => ref.watch(mapRepositoryProvider).points(),
    );
