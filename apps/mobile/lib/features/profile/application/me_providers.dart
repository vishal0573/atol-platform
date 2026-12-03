import 'package:atol_mobile/core/config/app_config_cache.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/features/profile/data/me_repository.dart';
import 'package:atol_mobile/features/profile/domain/models.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final meRepositoryProvider = Provider<MeRepository>(
  (ref) => MeRepository(
    dio: ref.watch(dioProvider),
    cache: ref.watch(appConfigCacheProvider),
  ),
);

/// Own details. Offline, falls back to the last copy saved on this phone.
/// A fresh answer also records this flavor's minimum app version and shows
/// the blocking update screen when the build is too old (ATOL-222).
final meProvider = FutureProvider<MeProfile>((ref) async {
  final repo = ref.watch(meRepositoryProvider);
  final flavor = ref.watch(flavorConfigProvider).flavor;
  try {
    final me = await repo.fetchMe();
    final min = me.minAppVersion[flavor.key];
    if (min != null) {
      await ref.read(appConfigCacheProvider).saveMinVersion(min);
      if (!isVersionAllowed(ref.read(appVersionProvider), min)) {
        ref.read(upgradeRequiredProvider.notifier).mark(min);
      }
    }
    return me;
  } on Object catch (e) {
    final f = failureFrom(e);
    final cached = repo.cachedMe();
    if (f is NetworkFailure && cached != null) return cached;
    throw f;
  }
});

/// Reporting manager, backup and delegate in force. A part the API refuses
/// (403) or cannot reach stays null; the screen shows a dash.
final profileExtrasProvider = FutureProvider<ProfileExtras>((ref) async {
  final me = await ref.watch(meProvider.future);
  final id = me.employeeId;
  if (id == null) return const ProfileExtras();
  final repo = ref.watch(meRepositoryProvider);
  Future<T?> soft<T>(Future<T> Function() f) async {
    try {
      return await f();
    } on Object catch (e) {
      final failure = failureFrom(e);
      if (failure is UnauthorizedFailure) rethrow;
      return null;
    }
  }

  final mgr = await soft(() => repo.managerOf(id));
  final delegate = await soft(() => repo.delegateOf(id));
  return ProfileExtras(
    managerName: mgr?.manager,
    backupName: mgr?.backup,
    delegate: delegate,
  );
});

final FutureProvider<List<DeviceInfo>> devicesProvider =
    FutureProvider.autoDispose<List<DeviceInfo>>((ref) async {
      try {
        return await ref.watch(meRepositoryProvider).devices();
      } on Object catch (e) {
        throw failureFrom(e);
      }
    });
