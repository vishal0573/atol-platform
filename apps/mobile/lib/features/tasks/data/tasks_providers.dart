import 'dart:async';

import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/features/tasks/data/tasks_repository.dart';
import 'package:atol_mobile/features/tasks/domain/task_models.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final tasksRepositoryProvider = Provider<TasksRepository>(
  (ref) => TasksRepository(
    dio: ref.watch(dioProvider),
    cache: ref.watch(jsonCacheProvider),
    submitter: ref.watch(outboxSubmitterProvider),
  ),
);

/// `team: false` is "mine", `true` is "my team" (managers).
// ignore: specify_nonobvious_property_types
final tasksListProvider = FutureProvider.autoDispose
    .family<Cached<List<AtolTask>>, bool>(
      (ref, team) => ref.watch(tasksRepositoryProvider).list(team: team),
    );

/// Keyed by id (family provider).
// ignore: specify_nonobvious_property_types
final taskDetailProvider = FutureProvider.autoDispose
    .family<Cached<AtolTask>, String>(
      (ref, id) => ref.watch(tasksRepositoryProvider).detail(id),
    );

/// "Now", refreshed every 30 seconds, so countdowns keep moving.
// ignore: specify_nonobvious_property_types
final nowTickProvider = StreamProvider.autoDispose<DateTime>((ref) async* {
  yield DateTime.now();
  yield* Stream.periodic(const Duration(seconds: 30), (_) => DateTime.now());
});
