import 'dart:async';

import 'package:atol_mobile/core/data/api_support.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/data/outbox_submitter.dart';
import 'package:atol_mobile/features/announcements/domain/announcement.dart';
import 'package:dio/dio.dart';

/// Announcement inbox (ATOL-619): feed, one message and the read receipt.
/// The feed and every opened message are saved on the phone; the first
/// unread messages are saved in the background so they open offline. A read
/// receipt goes through the outbox, so it is sent later when offline.
class AnnouncementsRepository {
  AnnouncementsRepository({
    required this.dio,
    required this.cache,
    required this.submitter,
  });

  final Dio dio;
  final JsonCacheStore cache;
  final OutboxSubmitter submitter;

  static const _prefetchCount = 10;

  static String readPath(String id) => '/announcements/$id/read';

  /// Announcement id of an outbox path, or null when it is not a receipt.
  static String? idOfRead(String path) =>
      RegExp(r'^/announcements/([^/]+)/read$').firstMatch(path)?.group(1);

  Future<Cached<AnnouncementFeed>> feed() async {
    final result = await cache.fetch(
      key: 'announcements:feed',
      load: () => guardApi(
        () async => (await dio.get<dynamic>(
          '/announcements',
          queryParameters: {'pageSize': 50},
        )).data,
      ),
      parse: AnnouncementFeed.fromJson,
    );
    if (!result.fromCache) {
      for (final a in result.value.items.take(_prefetchCount)) {
        unawaited(_prefetch(a.id));
      }
    }
    return result;
  }

  Future<void> _prefetch(String id) async {
    try {
      if (await cache.get('announcements:$id') != null) return;
      final r = await dio.get<dynamic>('/announcements/$id');
      await cache.put('announcements:$id', r.data);
    } on Object {
      // Saving for offline is best effort.
    }
  }

  Future<Cached<Announcement>> detail(String id) => cache.fetch(
    key: 'announcements:$id',
    load: () => guardApi(
      () async => (await dio.get<dynamic>('/announcements/$id')).data,
    ),
    parse: (j) => Announcement.fromJson(asJsonMap(j)),
  );

  /// Idempotent receipt; "not found" (withdrawn) counts as done.
  Future<SubmitResult> markRead(String id) => submitter.submit(
    method: 'POST',
    path: readPath(id),
    okCodes: const {'NOT_FOUND'},
  );
}
