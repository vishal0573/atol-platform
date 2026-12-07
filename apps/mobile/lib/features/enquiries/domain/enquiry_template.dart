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
    this.version,
    this.lineExtras = const {},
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
      version: (j['version'] as num?)?.toInt(),
      lineExtras: {
        for (final k in const ['material', 'weightT', 'specialNeeds'])
          if (first[k] case final Object v) k: v,
        'targetRatePaise': ?int.tryParse('${first['targetRatePaise'] ?? ''}'),
      },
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

  /// Row version of a server draft made by `POST /enquiries/:id/copy`.
  final int? version;

  /// What the first line carries besides route, vehicle, quantity and date
  /// (material, weight, special needs, target rate): the Post form does not
  /// edit these, so continuing a copied draft sends them back unchanged.
  final Map<String, Object> lineExtras;

  bool get isRfq => type == 'RFQ' || type == 'CONTRACT';

  static PickOption? _option(Object? v) {
    if (v is! Map) return null;
    final id = asString(v['id']);
    final name = asString(v['name']);
    return id == null || name == null ? null : PickOption(id: id, label: name);
  }
}
