import 'package:sentry_flutter/sentry_flutter.dart';

/// Removes personal data from text before it leaves the phone: emails, phone
/// numbers (Indian mobiles and other long digit runs) and tokens (JWTs,
/// `Bearer ...`, long hex or base64 secrets).
String scrubText(String input) {
  var s = input;
  s = s.replaceAll(RegExp(r'bearer\s+\S+', caseSensitive: false), '[token]');
  s = s.replaceAllMapped(
    RegExp(
      r'(token|password|otp)(["\x27]?\s*[:=]\s*)(\S+)',
      caseSensitive: false,
    ),
    (m) => '${m[1]}${m[2]}[token]',
  );
  s = s.replaceAll(
    RegExp(r'eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*'),
    '[token]',
  );
  s = s.replaceAll(
    RegExp(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+'),
    '[email]',
  );
  s = s.replaceAll(RegExp(r'\b[A-Fa-f0-9]{32,}\b'), '[token]');
  s = s.replaceAll(RegExp(r'\b[A-Za-z0-9_-]{40,}\b'), '[token]');
  // +91 98111 00001, 09811100001, 98111-00001 and other 10 to 15 digit runs.
  s = s.replaceAll(RegExp(r'\+?\d[\d\s\-()]{8,16}\d'), '[phone]');
  return s;
}

/// `beforeSend` hook: strips request data, user details and personal text.
/// Never returns null (errors are still reported), only cleaned.
SentryEvent? scrubEvent(SentryEvent event, Hint hint) {
  event
    ..request = null
    ..user = event.user == null ? null : SentryUser(id: event.user!.id)
    ..serverName = null;
  final message = event.message;
  if (message != null) {
    event.message = SentryMessage(
      scrubText(message.formatted),
      template: message.template == null ? null : scrubText(message.template!),
    );
  }
  for (final e in event.exceptions ?? const <SentryException>[]) {
    final v = e.value;
    if (v != null) e.value = scrubText(v);
  }
  event.extra = null;
  (event.breadcrumbs ?? const <Breadcrumb>[]).forEach(_scrubBreadcrumb);
  return event;
}

/// `beforeBreadcrumb` hook: keeps navigation and tap trails, drops bodies.
Breadcrumb? scrubBreadcrumb(Breadcrumb? crumb, Hint hint) {
  if (crumb == null) return null;
  _scrubBreadcrumb(crumb);
  return crumb;
}

void _scrubBreadcrumb(Breadcrumb b) {
  final m = b.message;
  if (m != null) b.message = scrubText(m);
  final data = b.data;
  if (data != null) {
    b.data = {
      for (final e in data.entries)
        if (!_sensitiveKey.hasMatch(e.key))
          e.key: e.value is String ? scrubText(e.value as String) : e.value,
    };
  }
}

final _sensitiveKey = RegExp(
  'body|data|header|cookie|token|authorization|password|otp|mobile|phone|email|query',
  caseSensitive: false,
);
