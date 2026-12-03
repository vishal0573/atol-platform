import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/features/email/data/email_repository.dart';
import 'package:atol_mobile/features/email/domain/email_models.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final emailRepositoryProvider = Provider<EmailRepository>(
  (ref) => EmailRepository(
    dio: ref.watch(dioProvider),
    cache: ref.watch(jsonCacheProvider),
  ),
);

final FutureProvider<Cached<EmailDigest>> emailDigestProvider =
    FutureProvider.autoDispose<Cached<EmailDigest>>(
      (ref) => ref.watch(emailRepositoryProvider).digest(),
    );

/// Filter of the unanswered list: `all`, `overdue` or `urgent`.
// ignore: specify_nonobvious_property_types
final emailListProvider = FutureProvider.autoDispose
    .family<List<EmailThreadRow>, String>(
      (ref, filter) => ref
          .watch(emailRepositoryProvider)
          .threads(overdue: filter == 'overdue', urgent: filter == 'urgent'),
    );

/// Keyed by thread id.
// ignore: specify_nonobvious_property_types
final emailThreadProvider = FutureProvider.autoDispose
    .family<EmailThreadDetail, String>(
      (ref, id) => ref.watch(emailRepositoryProvider).thread(id),
    );
