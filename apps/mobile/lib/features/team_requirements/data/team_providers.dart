import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/features/team_requirements/data/team_requirements_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final teamRequirementsRepositoryProvider = Provider<TeamRequirementsRepository>(
  (ref) => TeamRequirementsRepository(
    dio: ref.watch(dioProvider),
    cache: ref.watch(jsonCacheProvider),
  ),
);

/// All own-branch requirements (placements and enquiries).
final FutureProvider<TeamRequirementsResult> teamRequirementsProvider =
    FutureProvider.autoDispose<TeamRequirementsResult>(
      (ref) => ref.watch(teamRequirementsRepositoryProvider).all(),
    );

/// Enquiries only (the Enquiries screen).
final FutureProvider<TeamRequirementsResult> teamEnquiriesProvider =
    FutureProvider.autoDispose<TeamRequirementsResult>(
      (ref) => ref
          .watch(teamRequirementsRepositoryProvider)
          .all(enquiriesOnly: true),
    );
