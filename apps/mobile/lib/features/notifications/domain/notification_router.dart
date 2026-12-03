import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/features/notifications/domain/app_notification.dart';

/// Turns a notification into the screen it opens (ATOL-324, ATOL-418,
/// ATOL-431). Unknown or malformed input returns null so a bad push never
/// crashes the app.
///
/// Push payloads:
/// - `{type: 'requirement', kind: 'enquiry'|'placement', id}`
/// - `{type: 'task', id}` (team, management)
/// - `{type: 'whatsapp', id}` (team)
/// - `{type: 'quote', id}` (partner: my quotes)
abstract final class NotificationRouter {
  static final _id = RegExp(r'^[A-Za-z0-9-]{1,64}$');

  static String? pathFor(Map<String, Object?> data, Flavor flavor) {
    final type = data['type']?.toString();
    final id = data['id']?.toString();
    if (id == null || !_id.hasMatch(id)) return null;
    switch (type) {
      case 'requirement':
        final kind = data['kind']?.toString().toLowerCase();
        if (kind != 'enquiry' && kind != 'placement') return null;
        return switch (flavor) {
          Flavor.partner => Routes.requirement(kind!, id),
          Flavor.team => Routes.requirements,
          Flavor.management => Routes.home,
        };
      case 'task':
        return flavor == Flavor.partner ? null : Routes.task(id);
      case 'whatsapp':
        return flavor == Flavor.team ? Routes.waThread(id) : null;
      case 'quote':
        return flavor == Flavor.partner ? Routes.myQuotes : null;
    }
    return null;
  }

  /// Where an inbox row leads, or null when it has no screen on this app.
  static String? pathForInbox(AppNotification n, Flavor flavor) {
    final id = n.entityId;
    final entity = n.entityType;
    final type = n.type;
    if (id == null || !_id.hasMatch(id)) {
      return type.startsWith('quote.') && flavor == Flavor.partner
          ? Routes.myQuotes
          : null;
    }
    if (entity == 'Task' || type.startsWith('task.')) {
      return pathFor({'type': 'task', 'id': id}, flavor);
    }
    if (entity == 'WaConversation' ||
        type == 'wa.message_assigned' ||
        type == 'wa.reply_overdue') {
      return pathFor({'type': 'whatsapp', 'id': id}, flavor);
    }
    if (entity == 'Enquiry' || entity == 'Placement') {
      return pathFor({
        'type': 'requirement',
        'kind': entity!.toLowerCase(),
        'id': id,
      }, flavor);
    }
    if (type.startsWith('quote.')) {
      return flavor == Flavor.partner ? Routes.myQuotes : null;
    }
    return null;
  }
}
