import 'package:atol_mobile/core/data/api_support.dart';
import 'package:flutter/foundation.dart';

/// A WhatsApp conversation assigned to me (`GET /wa/conversations`).
@immutable
class WaConversation {
  const WaConversation({
    required this.id,
    required this.contactPhone,
    required this.status,
    required this.unreadCount,
    required this.windowOpen,
    required this.replyOverdue,
    this.name,
    this.firm,
    this.lastMessageAt,
    this.windowExpiresAt,
    this.lastMessageBody,
    this.lastMessageType,
    this.lastMessageIncoming = true,
    this.linkedNumber,
    this.vendorLanguage,
  });

  factory WaConversation.fromJson(Map<String, dynamic> j) {
    final last = (j['lastMessage'] as Map?)?.cast<String, dynamic>();
    final enquiry = (j['linkedEnquiry'] as Map?)?.cast<String, dynamic>();
    final placement = (j['linkedPlacement'] as Map?)?.cast<String, dynamic>();
    final vendor = (j['vendor'] as Map?)?.cast<String, dynamic>();
    return WaConversation(
      id: j['id'] as String,
      contactPhone: asString(j['contactPhone']) ?? '',
      status: (j['status'] as String? ?? 'NEW').toLowerCase(),
      unreadCount: (j['unreadCount'] as num?)?.toInt() ?? 0,
      windowOpen: j['windowOpen'] == true,
      replyOverdue: j['replyOverdue'] == true,
      name: asString((j['vendorContact'] as Map?)?['name']),
      firm: asString(vendor?['firm']),
      vendorLanguage: asString(vendor?['language']),
      lastMessageAt: asDate(j['lastMessageAt']),
      windowExpiresAt: asDate(j['windowExpiresAt']),
      lastMessageBody: asString(last?['body']),
      lastMessageType: asString(last?['type']),
      lastMessageIncoming: last?['direction'] != 'OUT',
      linkedNumber: asString(enquiry?['number'] ?? placement?['number']),
    );
  }

  final String id;
  final String contactPhone;

  /// Lower-case: new, assigned, replied, resolved.
  final String status;
  final int unreadCount;
  final bool windowOpen;
  final bool replyOverdue;
  final String? name;
  final String? firm;
  final String? vendorLanguage;
  final DateTime? lastMessageAt;
  final DateTime? windowExpiresAt;
  final String? lastMessageBody;
  final String? lastMessageType;
  final bool lastMessageIncoming;
  final String? linkedNumber;

  bool get isKnown => firm != null || name != null;
}

/// One message in a thread.
@immutable
class WaMessage {
  const WaMessage({
    required this.id,
    required this.incoming,
    required this.type,
    required this.status,
    required this.at,
    this.body,
    this.errorCode,
  });

  factory WaMessage.fromJson(Map<String, dynamic> j) => WaMessage(
    id: j['id'] as String,
    incoming: j['direction'] != 'OUT',
    type: asString(j['type']) ?? 'TEXT',
    status: (j['status'] as String? ?? 'QUEUED').toLowerCase(),
    at: asDate(j['timestamp']) ?? DateTime.now(),
    body: asString(j['body']),
    errorCode: asString(j['errorCode']),
  );

  final String id;
  final bool incoming;

  /// TEXT, TEMPLATE, IMAGE ...
  final String type;

  /// Lower-case `message_delivery` key: queued, sent, delivered, read, failed.
  final String status;
  final DateTime at;
  final String? body;
  final String? errorCode;

  bool get isText => type == 'TEXT' || type == 'TEMPLATE';
}

@immutable
class WaQuickReply {
  const WaQuickReply({
    required this.id,
    required this.title,
    required this.body,
  });

  factory WaQuickReply.fromJson(Map<String, dynamic> j) => WaQuickReply(
    id: j['id'] as String,
    title: asString(j['title']) ?? '',
    body: asString(j['body']) ?? '',
  );

  final String id;
  final String title;
  final String body;
}

/// An approved WhatsApp template that can be sent outside the 24-hour window.
@immutable
class WaTemplate {
  const WaTemplate({
    required this.id,
    required this.code,
    required this.body,
    required this.variables,
    required this.language,
  });

  factory WaTemplate.fromJson(Map<String, dynamic> j) => WaTemplate(
    id: j['id'] as String,
    code: asString(j['code']) ?? '',
    body: asString(j['body']) ?? '',
    language: asString(j['language']) ?? 'EN',
    variables: [
      for (final v in (j['variables'] as List? ?? const [])) v.toString(),
    ],
  );

  final String id;
  final String code;
  final String body;
  final String language;
  final List<String> variables;

  /// The body with `{{name}}` placeholders filled in (preview).
  String render(Map<String, String> vars) => body.replaceAllMapped(
    RegExp(r'\{\{\s*([\w.]+)\s*\}\}'),
    (m) => vars[m.group(1)] ?? m.group(0)!,
  );
}

/// A template with the values chosen to send.
@immutable
class TemplateChoice {
  const TemplateChoice(this.template, this.vars);

  final WaTemplate template;
  final Map<String, String> vars;
}
