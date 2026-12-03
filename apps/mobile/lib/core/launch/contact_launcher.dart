import 'package:atol_mobile/features/auth/domain/validators.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

/// E.164 digits (without the plus) of a phone the API sent: an Indian mobile
/// in any common spelling (`98111 00001`, `+91 98111 00001`, `09811100001`),
/// or another international number that already carries its `+`.
/// Returns null when it is not a dialable number.
String? dialDigits(String? raw) {
  if (raw == null) return null;
  final trimmed = raw.trim();
  if (trimmed.isEmpty) return null;
  final national = normaliseMobileInput(trimmed);
  if (isValidIndianMobile(national)) return '91$national';
  if (trimmed.startsWith('+')) {
    final d = trimmed.replaceAll(RegExp(r'\D'), '');
    if (d.length >= 8 && d.length <= 15) return d;
  }
  return null;
}

/// `tel:+919811100001`, or null for a number that cannot be dialled.
Uri? telUri(String? raw) {
  final d = dialDigits(raw);
  return d == null ? null : Uri.parse('tel:+$d');
}

/// `https://wa.me/919811100001` (opens WhatsApp), or null.
Uri? whatsappUri(String? raw) {
  final d = dialDigits(raw);
  return d == null ? null : Uri.https('wa.me', '/$d');
}

/// Opens a link in another app (dialler, WhatsApp). Behind an interface so
/// widget tests record the link instead of leaving the app.
// ignore: one_member_abstracts
abstract class ExternalLauncher {
  /// True when the system accepted the link.
  Future<bool> open(Uri uri);
}

class UrlLauncherExternal implements ExternalLauncher {
  const UrlLauncherExternal();

  @override
  Future<bool> open(Uri uri) async {
    try {
      return await launchUrl(uri, mode: LaunchMode.externalApplication);
    } on Object {
      return false;
    }
  }
}

final externalLauncherProvider = Provider<ExternalLauncher>(
  (ref) => const UrlLauncherExternal(),
);
