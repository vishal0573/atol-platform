import 'package:atol_mobile/core/data/api_support.dart';
import 'package:flutter/foundation.dart';

/// One announcement as `GET /announcements` and `GET /announcements/:id`
/// present it. The API already picks the Hindi or English text for the
/// signed-in person's language. [body] is only in the detail answer.
@immutable
class Announcement {
  const Announcement({
    required this.id,
    required this.title,
    this.body,
    this.publishedAt,
    this.expiresAt,
    this.requireRead = false,
    this.hasAttachment = false,
    this.read = false,
  });

  factory Announcement.fromJson(Map<String, dynamic> j) => Announcement(
    id: j['id'] as String,
    title: asString(j['title']) ?? '',
    body: asString(j['body']),
    publishedAt: asDate(j['publishedAt']),
    expiresAt: asDate(j['expiresAt']),
    requireRead: j['requireRead'] == true,
    hasAttachment: j['hasAttachment'] == true,
    read: j['read'] == true,
  );

  final String id;
  final String title;
  final String? body;
  final DateTime? publishedAt;
  final DateTime? expiresAt;

  /// The sender asked everyone to open it.
  final bool requireRead;
  final bool hasAttachment;
  final bool read;
}

/// The feed page plus the server's unread count (`meta.unreadCount`).
@immutable
class AnnouncementFeed {
  const AnnouncementFeed({required this.items, required this.unreadCount});

  factory AnnouncementFeed.fromJson(Object? body) {
    final meta = body is Map ? body['meta'] : null;
    final items = asJsonList(body).map(Announcement.fromJson).toList();
    return AnnouncementFeed(
      items: items,
      unreadCount: meta is Map && meta['unreadCount'] is num
          ? (meta['unreadCount'] as num).toInt()
          : items.where((a) => !a.read).length,
    );
  }

  final List<Announcement> items;
  final int unreadCount;
}
