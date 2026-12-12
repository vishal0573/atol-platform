import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/features/profile/data/account_deletion_repository.dart';
import 'package:atol_mobile/features/profile/domain/account_deletion.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final accountDeletionRepositoryProvider = Provider<AccountDeletionRepository>(
  (ref) => ApiAccountDeletionRepository(ref.watch(dioProvider)),
);

/// Latest deletion request, or null when there is none.
final FutureProvider<AccountDeletionRequest?> accountDeletionProvider =
    FutureProvider.autoDispose<AccountDeletionRequest?>((ref) async {
      try {
        return await ref.watch(accountDeletionRepositoryProvider).latest();
      } on Object catch (e) {
        throw failureFrom(e);
      }
    });
