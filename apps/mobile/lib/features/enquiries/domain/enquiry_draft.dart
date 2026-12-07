import 'dart:convert';

import 'package:atol_mobile/features/enquiries/domain/enquiry_template.dart';
import 'package:atol_mobile/features/enquiries/domain/pick_option.dart';
import 'package:flutter/foundation.dart';

/// Largest attachment the server accepts (M03 US-03: 25 MB).
const int maxAttachmentBytes = 25 * 1024 * 1024;

/// File types of the customer email / RFQ (the server still sniffs content).
const List<String> attachmentExtensions = [
  'pdf',
  'xlsx',
  'xls',
  'docx',
  'msg',
  'eml',
  'jpg',
  'jpeg',
  'png',
];

/// A file chosen on the phone and not sent yet.
@immutable
class DraftAttachment {
  const DraftAttachment({
    required this.name,
    required this.path,
    required this.size,
    this.uploadedId,
  });

  factory DraftAttachment.fromJson(Map<String, dynamic> j) => DraftAttachment(
    name: j['name'] as String? ?? '',
    path: j['path'] as String? ?? '',
    size: (j['size'] as num?)?.toInt() ?? 0,
    uploadedId: j['uploadedId'] as String?,
  );

  final String name;
  final String path;
  final int size;

  /// Server file id once uploaded (a retry never uploads twice).
  final String? uploadedId;

  DraftAttachment uploaded(String id) =>
      DraftAttachment(name: name, path: path, size: size, uploadedId: id);

  Map<String, dynamic> toJson() => {
    'name': name,
    'path': path,
    'size': size,
    'uploadedId': ?uploadedId,
  };
}

/// `1.5 MB` / `200 KB` for the file list.
String formatFileSize(int bytes) => bytes >= 1024 * 1024
    ? '${(bytes / (1024 * 1024)).toStringAsFixed(1)} MB'
    : '${(bytes / 1024).round().clamp(1, 1024)} KB';

/// Why a picked file is refused before anything is sent.
enum AttachmentProblem { type, size, empty }

AttachmentProblem? checkAttachment(String name, int size) {
  final dot = name.lastIndexOf('.');
  final ext = dot >= 0 ? name.substring(dot + 1).toLowerCase() : '';
  if (!attachmentExtensions.contains(ext)) return AttachmentProblem.type;
  if (size <= 0) return AttachmentProblem.empty;
  if (size > maxAttachmentBytes) return AttachmentProblem.size;
  return null;
}

/// The Post form as the user left it. Saved on the phone after every change,
/// so a lost signal or a closed app never loses it; posting itself needs a
/// connection (US-M21-07 edge case).
@immutable
class EnquiryDraft {
  const EnquiryDraft({
    this.rfq = false,
    this.client,
    this.from,
    this.to,
    this.vehicleType,
    this.qty = 1,
    this.loadingAt,
    this.remarks = '',
    this.attachments = const [],
    this.copiedFrom,
    this.serverId,
    this.serverVersion,
    this.lineExtras = const {},
  });

  factory EnquiryDraft.fromJson(Map<String, dynamic> j) => EnquiryDraft(
    rfq: j['rfq'] == true,
    client: _opt(j['client']),
    from: _opt(j['from']),
    to: _opt(j['to']),
    vehicleType: _opt(j['vehicleType']),
    qty: ((j['qty'] as num?)?.toInt() ?? 1).clamp(1, 50),
    loadingAt: DateTime.tryParse(j['loadingAt'] as String? ?? ''),
    remarks: j['remarks'] as String? ?? '',
    attachments: [
      for (final a in (j['attachments'] as List? ?? const []))
        if (a is Map) DraftAttachment.fromJson(a.cast<String, dynamic>()),
    ],
    copiedFrom: j['copiedFrom'] as String?,
    serverId: j['serverId'] as String?,
    serverVersion: (j['serverVersion'] as num?)?.toInt(),
    lineExtras: (j['lineExtras'] as Map?)?.cast<String, Object>() ?? const {},
  );

  /// "Copy previous": everything except the date (US-M21-07.2); attachments
  /// are never copied, the new request needs its own customer file.
  ///
  /// With [onServer] the template is the DRAFT the server made, and the form
  /// continues that very enquiry (update, then post) instead of creating a
  /// second one.
  factory EnquiryDraft.fromTemplate(
    EnquiryTemplate t, {
    bool onServer = false,
  }) => EnquiryDraft(
    rfq: t.isRfq,
    client: t.client.id.isEmpty ? null : t.client,
    from: t.from,
    to: t.to,
    vehicleType: t.vehicleType,
    qty: t.qty,
    remarks: t.remarks ?? '',
    copiedFrom: t.number,
    serverId: onServer ? t.id : null,
    serverVersion: onServer ? t.version : null,
    lineExtras: onServer ? t.lineExtras : const {},
  );

  static EnquiryDraft? decode(String? raw) {
    if (raw == null || raw.isEmpty) return null;
    try {
      final j = jsonDecode(raw);
      return j is Map ? EnquiryDraft.fromJson(j.cast<String, dynamic>()) : null;
    } on FormatException {
      return null;
    }
  }

  final bool rfq;
  final PickOption? client;
  final PickOption? from;
  final PickOption? to;
  final PickOption? vehicleType;
  final int qty;
  final DateTime? loadingAt;
  final String remarks;
  final List<DraftAttachment> attachments;

  /// Number of the enquiry this was copied from (for the note on the form).
  final String? copiedFrom;

  /// The server DRAFT this form continues (online "Copy previous"), and its
  /// row version. Null when the form has no server enquiry yet.
  final String? serverId;
  final int? serverVersion;
  final Map<String, Object> lineExtras;

  /// Nothing worth saving yet.
  bool get isEmpty =>
      client == null &&
      from == null &&
      to == null &&
      vehicleType == null &&
      remarks.trim().isEmpty &&
      attachments.isEmpty &&
      loadingAt == null;

  /// An RFQ or contract goes out only with the customer's email or RFQ
  /// attached (US-M03-03.3).
  bool get missingAttachment => rfq && attachments.isEmpty;

  /// Everything needed to post (the form's own check).
  bool complete(DateTime now) {
    if (client == null) return false;
    if (rfq) return attachments.isNotEmpty;
    return from != null &&
        to != null &&
        vehicleType != null &&
        loadingAt != null &&
        loadingAt!.isAfter(now);
  }

  EnquiryDraft copyWith({
    bool? rfq,
    PickOption? client,
    PickOption? from,
    PickOption? to,
    PickOption? vehicleType,
    int? qty,
    DateTime? loadingAt,
    bool clearLoadingAt = false,
    String? remarks,
    List<DraftAttachment>? attachments,
    String? copiedFrom,
    String? serverId,
    int? serverVersion,
  }) => EnquiryDraft(
    rfq: rfq ?? this.rfq,
    client: client ?? this.client,
    from: from ?? this.from,
    to: to ?? this.to,
    vehicleType: vehicleType ?? this.vehicleType,
    qty: qty ?? this.qty,
    loadingAt: clearLoadingAt ? null : (loadingAt ?? this.loadingAt),
    remarks: remarks ?? this.remarks,
    attachments: attachments ?? this.attachments,
    copiedFrom: copiedFrom ?? this.copiedFrom,
    serverId: serverId ?? this.serverId,
    serverVersion: serverVersion ?? this.serverVersion,
    lineExtras: lineExtras,
  );

  String encode() => jsonEncode(toJson());

  Map<String, dynamic> toJson() => {
    'rfq': rfq,
    'client': _json(client),
    'from': _json(from),
    'to': _json(to),
    'vehicleType': _json(vehicleType),
    'qty': qty,
    'loadingAt': loadingAt?.toIso8601String(),
    'remarks': remarks,
    'attachments': [for (final a in attachments) a.toJson()],
    'copiedFrom': copiedFrom,
    'serverId': serverId,
    'serverVersion': serverVersion,
    'lineExtras': lineExtras,
  };

  static Map<String, dynamic>? _json(PickOption? o) =>
      o == null ? null : {'id': o.id, 'label': o.label};

  static PickOption? _opt(Object? v) {
    if (v is! Map) return null;
    final id = v['id'];
    final label = v['label'];
    return id is String && label is String
        ? PickOption(id: id, label: label)
        : null;
  }
}
