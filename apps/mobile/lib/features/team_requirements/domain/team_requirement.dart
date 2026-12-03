import 'package:atol_mobile/core/data/api_support.dart';
import 'package:flutter/foundation.dart';

/// One vehicle line of an enquiry (id needed to enter a rate on one line).
@immutable
class TeamLine {
  const TeamLine({
    required this.id,
    required this.origin,
    required this.destination,
    required this.qty,
  });

  final String? id;
  final String origin;
  final String destination;
  final int qty;
}

/// Row of the Team "my requirements" list: an enquiry or a placement of the
/// caller's branch (the server scopes both lists).
@immutable
class TeamRequirement {
  const TeamRequirement({
    required this.isEnquiry,
    required this.id,
    required this.number,
    required this.status,
    required this.origin,
    required this.destination,
    required this.vehicleType,
    required this.qty,
    this.client,
    this.priority = 'NORMAL',
    this.moreLines = 0,
    this.lines = const [],
    this.at,
    this.sortAt,
  });

  factory TeamRequirement.fromEnquiry(Map<String, dynamic> j) {
    final lines = (j['enquiryLines'] as List? ?? const [])
        .whereType<Map<dynamic, dynamic>>()
        .map((e) => e.cast<String, dynamic>())
        .toList();
    final first = lines.isEmpty ? const <String, dynamic>{} : lines.first;
    return TeamRequirement(
      isEnquiry: true,
      id: j['id'] as String,
      number: asString(j['number']) ?? '',
      status: (j['status'] as String? ?? '').toLowerCase(),
      client: _name(j['client']),
      origin: _routeEnd(first['route'], 'origin'),
      destination: _routeEnd(first['route'], 'destination'),
      vehicleType: _name(first['vehicleType']) ?? '',
      qty: (j['totalQty'] as num?)?.toInt() ?? 0,
      priority: (j['priority'] as String? ?? 'NORMAL').toUpperCase(),
      moreLines: lines.length > 1 ? lines.length - 1 : 0,
      lines: [
        for (final l in lines)
          TeamLine(
            id: asString(l['id']),
            origin: _routeEnd(l['route'], 'origin'),
            destination: _routeEnd(l['route'], 'destination'),
            qty: (l['qty'] as num?)?.toInt() ?? 1,
          ),
      ],
      at: asDate(first['loadingAt']),
      sortAt: asDate(j['createdAt']),
    );
  }

  factory TeamRequirement.fromPlacement(Map<String, dynamic> j) =>
      TeamRequirement(
        isEnquiry: false,
        id: j['id'] as String,
        number: asString(j['number']) ?? '',
        status: (j['status'] as String? ?? '').toLowerCase(),
        client: _name(j['client']),
        origin: _routeEnd(j['route'], 'origin'),
        destination: _routeEnd(j['route'], 'destination'),
        vehicleType: _name(j['vehicleType']) ?? '',
        qty: (j['qtyRequired'] as num?)?.toInt() ?? 0,
        priority: (j['priority'] as String? ?? 'NORMAL').toUpperCase(),
        at: asDate(j['loadingAt']),
        sortAt: asDate(j['createdAt']),
      );

  static String? _name(Object? o) => o is Map ? asString(o['name']) : null;

  static String _routeEnd(Object? route, String end) =>
      route is Map ? (_name(route[end]) ?? '') : '';

  final bool isEnquiry;
  final String id;
  final String number;

  /// Lower-case status key (`enquiry.*` or `placement.*` in the status table).
  final String status;
  final String? client;
  final String origin;
  final String destination;
  final String vehicleType;
  final int qty;
  final String priority;
  final int moreLines;

  /// Enquiry lines (empty for a placement).
  final List<TeamLine> lines;

  /// Loading time, when known.
  final DateTime? at;
  final DateTime? sortAt;

  String get entity => isEnquiry ? 'enquiry' : 'placement';
}
