import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/features/announcements/data/announcements_repository.dart';
import 'package:atol_mobile/features/announcements/domain/announcement.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

final announcementsRepositoryProvider = Provider<AnnouncementsRepository>(
  (ref) => AnnouncementsRepository(
    dio: ref.watch(dioProvider),
    cache: ref.watch(jsonCacheProvider),
    submitter: ref.watch(outboxSubmitterProvider),
  ),
);

final FutureProvider<Cached<AnnouncementFeed>> announcementFeedProvider =
    FutureProvider.autoDispose<Cached<AnnouncementFeed>>(
      (ref) => ref.watch(announcementsRepositoryProvider).feed(),
    );

/// Keyed by announcement id.
// ignore: specify_nonobvious_property_types
final announcementDetailProvider = FutureProvider.autoDispose
    .family<Cached<Announcement>, String>(
      (ref, id) => ref.watch(announcementsRepositoryProvider).detail(id),
    );

/// Ids whose read receipt is still waiting in the outbox.
// ignore: specify_nonobvious_property_types
final readQueuedProvider = Provider.autoDispose<Set<String>>((ref) {
  final unsent = ref.watch(unsentEntriesProvider).value ?? const [];
  return {
    for (final e in unsent) ?AnnouncementsRepository.idOfRead(e.path),
  };
});

/// New (unread) announcements for the badge on the home screens; 0 while
/// loading or when the feed cannot be loaded.
// ignore: specify_nonobvious_property_types
final unreadAnnouncementsProvider = Provider.autoDispose<int>((ref) {
  final feed = ref.watch(announcementFeedProvider).value?.value;
  if (feed == null) return 0;
  final queued = ref.watch(readQueuedProvider);
  final locally = feed.items.where((a) => !a.read && queued.contains(a.id));
  final n = feed.unreadCount - locally.length;
  return n < 0 ? 0 : n;
});
