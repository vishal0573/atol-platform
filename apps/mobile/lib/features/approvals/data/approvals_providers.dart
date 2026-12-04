import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/features/approvals/data/approvals_repository.dart';
import 'package:atol_mobile/features/approvals/domain/approval_models.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final approvalsRepositoryProvider = Provider<ApprovalsRepository>(
  (ref) => ApprovalsRepository(
    dio: ref.watch(dioProvider),
    cache: ref.watch(jsonCacheProvider),
  ),
);

// The auto-dispose provider type is long and adds nothing here.
// ignore: specify_nonobvious_property_types
final pendingApprovalsProvider =
    FutureProvider.autoDispose<Cached<List<PendingApproval>>>(
      (ref) => ref.watch(approvalsRepositoryProvider).pending(),
    );
