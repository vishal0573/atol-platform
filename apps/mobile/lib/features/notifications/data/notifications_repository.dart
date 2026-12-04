import 'package:atol_mobile/core/data/api_support.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/data/outbox_submitter.dart';
import 'package:atol_mobile/features/notifications/domain/app_notification.dart';
import 'package:dio/dio.dart';

/// The in-app notification inbox (M16). Reading is cached for offline;
/// acknowledging goes through the outbox. Marking read is best effort.
class NotificationsRepository {
  NotificationsRepository({
    required this.dio,
    required this.cache,
    required this.submitter,
  });

  final Dio dio;
  final JsonCacheStore cache;
  final OutboxSubmitter submitter;

  static String ackPath(String id) => '/me/notifications/$id/ack';

  Future<Cached<List<AppNotification>>> list() => cache.fetch(
    key: 'notifications:first',
    load: () => guardApi(
      () async => (await dio.get<dynamic>(
        '/me/notifications',
        queryParameters: {'limit': 50},
      )).data,
    ),
    parse: (j) => asJsonList(j).map(AppNotification.fromJson).toList(),
  );

  Future<int> unreadCount() => guardApi(() async {
    final res = await dio.get<dynamic>('/me/notifications/unread-count');
    final m = asJsonMap(res.data);
    return (m['unreadCount'] as num?)?.toInt() ?? 0;
  });

  Future<void> markRead(String id) => guardApi(() async {
    await dio.post<dynamic>('/me/notifications/$id/read');
  });

  /// `POST /messages/:id/seen` (204, idempotent): this phone showed the push,
  /// so the waiting WhatsApp copy is not needed. Fails like any call; the
  /// caller keeps the id and tries again later.
  Future<void> markPushSeen(String messageId) => guardApi(() async {
    await dio.post<dynamic>('/messages/$messageId/seen');
  });

  Future<void> markAllRead() => guardApi(() async {
    await dio.post<dynamic>('/me/notifications/read-all');
  });

  /// ALREADY_ACKNOWLEDGED (another phone, or a replay) counts as done.
  Future<SubmitResult> acknowledge(String id) => submitter.submit(
    method: 'POST',
    path: ackPath(id),
    okCodes: const {'ALREADY_ACKNOWLEDGED'},
  );
}
