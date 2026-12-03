import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/router/app_router.dart';

/// Turns a notification payload into the screen it opens (ATOL-324).
///
/// Payload: `{type: 'requirement', kind: 'enquiry'|'placement', id: '<uuid>'}`.
/// Partner opens the requirement detail; Team opens its requirements list
/// (it has no detail screen yet); Management opens home. Unknown or
/// malformed payloads return null so a bad push never crashes the app.
abstract final class NotificationRouter {
  static final _id = RegExp(r'^[A-Za-z0-9-]{1,64}$');

  static String? pathFor(Map<String, Object?> data, Flavor flavor) {
    if (data['type'] != 'requirement') return null;
    final kind = data['kind']?.toString().toLowerCase();
    final id = data['id']?.toString();
    if (kind != 'enquiry' && kind != 'placement') return null;
    if (id == null || !_id.hasMatch(id)) return null;
    return switch (flavor) {
      Flavor.partner => Routes.requirement(kind!, id),
      Flavor.team => Routes.requirements,
      Flavor.management => Routes.home,
    };
  }
}
