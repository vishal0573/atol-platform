import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/data/outbox_submitter.dart';
import 'package:atol_mobile/core/db/app_database.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final jsonCacheProvider = Provider<JsonCacheStore>(
  (ref) => JsonCacheStore(ref.watch(databaseProvider)),
);

final outboxSubmitterProvider = Provider<OutboxSubmitter>(
  (ref) => OutboxSubmitter(
    outbox: ref.watch(outboxRepositoryProvider),
    dio: ref.watch(dioProvider),
  ),
);

/// Unsent outbox entries (pending and failed), live.
final unsentEntriesProvider = StreamProvider<List<OutboxEntry>>(
  (ref) => ref.watch(outboxRepositoryProvider).watchUnsent(),
);
