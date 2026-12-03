import 'package:atol_mobile/core/data/api_support.dart';
import 'package:flutter/foundation.dart';

/// One thread row of `GET /email/threads` (and the digest `items[]`).
@immutable
class EmailThreadRow {
  const EmailThreadRow({
    required this.id,
    required this.subject,
    required this.overdue,
    required this.urgent,
    this.status,
    this.senderName,
    this.senderAddr,
    this.ownerName,
    this.slaDueAt,
    this.lastMessageAt,
    this.messageCount,
    this.summary,
  });

  factory EmailThreadRow.fromJson(Map<String, dynamic> j) => EmailThreadRow(
    id: j['id'] as String,
    subject: asString(j['subject']) ?? '',
    overdue: j['overdue'] == true,
    // Urgency is an enum on the thread; only HIGH is "urgent".
    urgent: j['urgency'] == 'HIGH',
    status: asString(j['status']),
    senderName: asString(j['senderName']),
    senderAddr: asString(j['senderAddr']),
    ownerName: asString((j['assignedTo'] as Map?)?['name']),
    slaDueAt: asDate(j['slaDueAt']),
    lastMessageAt: asDate(j['lastMessageAt']),
    messageCount: (j['messageCount'] as num?)?.toInt(),
    summary: asString(j['summary']),
  );

  final String id;
  final String subject;
  final bool overdue;
  final bool urgent;
  final String? status;
  final String? senderName;
  final String? senderAddr;
  final String? ownerName;
  final DateTime? slaDueAt;
  final DateTime? lastMessageAt;
  final int? messageCount;
  final String? summary;

  String get sender => senderName ?? senderAddr ?? '';
}

/// `GET /email/digest`: counts and the top open threads.
@immutable
class EmailDigest {
  const EmailDigest({
    required this.overdue,
    required this.dueToday,
    required this.urgent,
    required this.unanswered,
    required this.items,
  });

  factory EmailDigest.fromJson(Map<String, dynamic> j) => EmailDigest(
    overdue: (j['overdue'] as num?)?.toInt() ?? 0,
    dueToday: (j['dueToday'] as num?)?.toInt() ?? 0,
    urgent: (j['urgent'] as num?)?.toInt() ?? 0,
    unanswered: (j['unanswered'] as num?)?.toInt() ?? 0,
    items: [
      for (final i in (j['items'] as List? ?? const []))
        if (i is Map) EmailThreadRow.fromJson(i.cast<String, dynamic>()),
    ],
  );

  final int overdue;
  final int dueToday;
  final int urgent;
  final int unanswered;
  final List<EmailThreadRow> items;
}

/// A message inside a thread (drafts are never shown on the phone).
@immutable
class EmailMessageView {
  const EmailMessageView({
    required this.id,
    required this.incoming,
    required this.body,
    this.from,
    this.at,
  });

  factory EmailMessageView.fromJson(Map<String, dynamic> j) => EmailMessageView(
    id: j['id'] as String,
    incoming: j['direction'] == 'IN',
    body: asString(j['bodyText']) ?? '',
    from: asString(j['fromAddr']),
    at: asDate(j['occurredAt']),
  );

  final String id;
  final bool incoming;
  final String body;
  final String? from;
  final DateTime? at;
}

/// `GET /email/threads/:id`, the parts the thread summary screen shows.
@immutable
class EmailThreadDetail {
  const EmailThreadDetail({required this.row, required this.messages});

  factory EmailThreadDetail.fromJson(Map<String, dynamic> j) =>
      EmailThreadDetail(
        row: EmailThreadRow.fromJson(j),
        messages: [
          for (final m in (j['emailMessages'] as List? ?? const []))
            if (m is Map && m['isDraft'] != true)
              EmailMessageView.fromJson(m.cast<String, dynamic>()),
        ],
      );

  final EmailThreadRow row;
  final List<EmailMessageView> messages;

  EmailMessageView? get lastIncoming =>
      messages.where((m) => m.incoming).lastOrNull;
}
