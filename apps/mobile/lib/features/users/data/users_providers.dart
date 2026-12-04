import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/features/users/data/users_repository.dart';
import 'package:atol_mobile/features/users/domain/user_models.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final usersRepositoryProvider = Provider<UsersRepository>(
  (ref) => UsersRepository(dio: ref.watch(dioProvider)),
);

/// Search text of the Users screen.
// Family providers need no explicit type annotation.
// ignore: specify_nonobvious_property_types
final userSearchProvider = FutureProvider.autoDispose
    .family<List<ManagedUser>, String>(
      (ref, query) => ref.watch(usersRepositoryProvider).search(query),
    );

// Family providers need no explicit type annotation.
// ignore: specify_nonobvious_property_types
final userDevicesProvider = FutureProvider.autoDispose
    .family<List<UserDevice>, String>(
      (ref, userId) => ref.watch(usersRepositoryProvider).devices(userId),
    );
