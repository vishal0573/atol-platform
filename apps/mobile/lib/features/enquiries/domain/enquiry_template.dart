import 'package:atol_mobile/core/data/api_support.dart';
import 'package:atol_mobile/features/enquiries/domain/pick_option.dart';
import 'package:flutter/foundation.dart';

/// A past enquiry the user can copy from ("Copy previous", US-M21-07.2).
/// Only what the quick-post form can prefill; dates, status and quotes are
/// never part of a copy (US-M03-09.1).
@immutable
class EnquiryTemplate {
  const EnquiryTemplate({
    required this.id,
    required this.number,
    required this.status,
    required this.type,
    required this.client,
    required this.qty,
    this.from,
    this.to,
    this.vehicleType,
    this.remarks,
  });

  factory EnquiryTemplate.fromJson(Map<String, dynamic> j) {
    final lines = (j['enquiryLines'] as List? ?? const [])
        .whereType<Map<dynamic, dynamic>>()
        .map((e) => e.cast<String, dynamic>())
        .toList();
    final first = lines.isEmpty ? const <String, dynamic>{} : lines.first;
    final route = (first['route'] as Map?)?.cast<String, dynamic>();
    return EnquiryTemplate(
      id: j['id'] as String,
      number: asString(j['number']) ?? '',
      status: (asString(j['status']) ?? '').toLowerCase(),
      type: (asString(j['type']) ?? 'SINGLE').toUpperCase(),
      client: _option(j['client']) ?? const PickOption(id: '', label: ''),
      from: _option(route?['origin']),
      to: _option(route?['destination']),
      vehicleType: _option(first['vehicleType']),
      qty: ((first['qty'] as num?)?.toInt() ?? 1).clamp(1, 50),
      remarks: asString(j['remarks']),
    );
  }

  final String id;
  final String number;
  final String status;
  final String type;
  final PickOption client;
  final PickOption? from;
  final PickOption? to;
  final PickOption? vehicleType;
  final int qty;
  final String? remarks;

  bool get isRfq => type == 'RFQ' || type == 'CONTRACT';

  static PickOption? _option(Object? v) {
    if (v is! Map) return null;
    final id = asString(v['id']);
    final name = asString(v['name']);
    return id == null || name == null ? null : PickOption(id: id, label: name);
  }
}
