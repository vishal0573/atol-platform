import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/features/help/data/help_repository.dart';
import 'package:atol_mobile/features/help/domain/help_models.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final helpRepositoryProvider = Provider<HelpRepository>(
  (ref) => HelpRepository(
    dio: ref.watch(dioProvider),
    cache: ref.watch(jsonCacheProvider),
    submitter: ref.watch(outboxSubmitterProvider),
    prefs: ref.watch(sharedPreferencesProvider),
    app: ref.watch(flavorConfigProvider).flavor.key,
  ),
);

final FutureProvider<Cached<List<HelpVideo>>> helpVideosProvider =
    FutureProvider.autoDispose<Cached<List<HelpVideo>>>(
      (ref) => ref.watch(helpRepositoryProvider).videos(),
    );

final FutureProvider<Cached<String?>> helpdeskProvider =
    FutureProvider.autoDispose<Cached<String?>>(
      (ref) => ref.watch(helpRepositoryProvider).helpdesk(),
    );

/// The tour, forced (re-opened from Help) or not (first-login check).
// ignore: specify_nonobvious_property_types
final helpTourProvider = FutureProvider.autoDispose
    .family<Cached<HelpTour?>, bool>(
      (ref, force) => ref.watch(helpRepositoryProvider).tour(force: force),
    );
