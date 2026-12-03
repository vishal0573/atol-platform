import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/features/notifications/data/notifications_repository.dart';
import 'package:atol_mobile/features/notifications/domain/app_notification.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final notificationsRepositoryProvider = Provider<NotificationsRepository>(
  (ref) => NotificationsRepository(
    dio: ref.watch(dioProvider),
    cache: ref.watch(jsonCacheProvider),
    submitter: ref.watch(outboxSubmitterProvider),
  ),
);

final FutureProvider<Cached<List<AppNotification>>> notificationsProvider =
    FutureProvider.autoDispose<Cached<List<AppNotification>>>(
      (ref) => ref.watch(notificationsRepositoryProvider).list(),
    );

/// Number on the bell. Any failure (offline, signed out) shows no badge.
final FutureProvider<int> unreadCountProvider = FutureProvider.autoDispose<int>(
  (ref) async {
    try {
      return await ref.watch(notificationsRepositoryProvider).unreadCount();
    } on Object {
      return 0;
    }
  },
);
