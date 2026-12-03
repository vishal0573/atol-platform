import 'package:atol_mobile/core/data/api_support.dart';
import 'package:flutter/foundation.dart';

/// One vehicle line of a requirement (an enquiry line, or the whole
/// placement). Place names arrive already in the user's language.
@immutable
class RequirementLine {
  const RequirementLine({
    required this.lineNo,
    required this.qty,
    required this.origin,
    required this.destination,
    required this.vehicleType,
    this.loadingAt,
    this.material,
    this.weightT,
    this.specialNeeds,
    this.lineId,
  });

  factory RequirementLine.fromJson(Map<String, dynamic> j) {
    final route = (j['route'] as Map?)?.cast<String, dynamic>() ?? const {};
    return RequirementLine(
      lineNo: (j['lineNo'] as num?)?.toInt() ?? 1,
      qty: (j['qty'] as num?)?.toInt() ?? 1,
      origin: asString(route['origin']) ?? '',
      destination: asString(route['destination']) ?? '',
      vehicleType: asString(j['vehicleType']) ?? '',
      loadingAt: asDate(j['loadingAt']),
      material: asString(j['material']),
      weightT: (j['weightT'] as num?)?.toDouble(),
      specialNeeds: asString(j['specialNeeds']),
      lineId: asString(j['id']),
    );
  }

  final int lineNo;
  final int qty;
  final String origin;
  final String destination;
  final String vehicleType;
  final DateTime? loadingAt;
  final String? material;
  final double? weightT;
  final String? specialNeeds;

  /// Enquiry line id (needed to quote one line of a multi-line enquiry).
  final String? lineId;
}

/// Row of the partner list (`GET /vendor/requirements`).
@immutable
class VendorRequirementSummary {
  const VendorRequirementSummary({
    required this.kind,
    required this.id,
    required this.number,
    required this.status,
    required this.priority,
    required this.totalQty,
    required this.lines,
    this.loadingAt,
    this.quoteDeadlineAt,
    this.opened = false,
  });

  factory VendorRequirementSummary.fromJson(Map<String, dynamic> j) {
    final kind = (j['kind'] as String? ?? 'PLACEMENT').toUpperCase();
    final lines = kind == 'ENQUIRY'
        ? [
            for (final l in (j['lines'] as List? ?? const []))
              if (l is Map) RequirementLine.fromJson(l.cast<String, dynamic>()),
          ]
        : [
            RequirementLine.fromJson({
              'lineNo': 1,
              'qty': j['totalQty'],
              'route': j['route'],
              'vehicleType': j['vehicleType'],
              'loadingAt': j['loadingAt'],
            }),
          ];
    return VendorRequirementSummary(
      kind: kind,
      id: j['id'] as String,
      number: asString(j['number']) ?? '',
      status: (j['status'] as String? ?? '').toLowerCase(),
      priority: (j['priority'] as String? ?? 'NORMAL').toUpperCase(),
      totalQty: (j['totalQty'] as num?)?.toInt() ?? 0,
      lines: lines,
      loadingAt:
          asDate(j['loadingAt']) ??
          (lines.isEmpty ? null : lines.first.loadingAt),
      quoteDeadlineAt: asDate(j['quoteDeadlineAt']),
      opened: j['opened'] == true,
    );
  }

  /// `ENQUIRY` or `PLACEMENT`.
  final String kind;
  final String id;
  final String number;

  /// Lower-case status key for the master status table.
  final String status;

  /// `NORMAL`, `URGENT` or `CRITICAL`.
  final String priority;
  final int totalQty;
  final List<RequirementLine> lines;
  final DateTime? loadingAt;
  final DateTime? quoteDeadlineAt;
  final bool opened;

  bool get isEnquiry => kind == 'ENQUIRY';
  RequirementLine? get first => lines.isEmpty ? null : lines.first;
  String get pathKind => isEnquiry ? 'enquiry' : 'placement';
}

/// The calling vendor's own line of a placement. The rate is the vendor's
/// own agreed rate, never the client rate.
@immutable
class MyAllocation {
  const MyAllocation({
    required this.lineNo,
    required this.status,
    this.vehicleRegNo,
    this.driverName,
    this.driverMobile,
    this.ratePaise,
    this.reportingAt,
    this.detailsReceived = false,
  });

  factory MyAllocation.fromJson(Map<String, dynamic> j) => MyAllocation(
    lineNo: (j['lineNo'] as num?)?.toInt() ?? 1,
    status: (j['status'] as String? ?? 'pending').toLowerCase(),
    vehicleRegNo: asString(j['vehicleRegNo']),
    driverName: asString(j['driverName']),
    driverMobile: asString(j['driverMobile']),
    ratePaise: (j['ratePaise'] as num?)?.toInt(),
    reportingAt: asDate(j['reportingAt']),
    detailsReceived: j['detailsReceived'] == true,
  );

  final int lineNo;

  /// Lower-case `allocation_line` status key.
  final String status;
  final String? vehicleRegNo;
  final String? driverName;
  final String? driverMobile;
  final int? ratePaise;
  final DateTime? reportingAt;
  final bool detailsReceived;

  /// Vendor may add vehicle and driver, or decline, only while SELECTED.
  bool get isSelected => status == 'selected';
  bool get needsDetails => isSelected && !detailsReceived;
}

@immutable
class VendorRequirementDetail {
  const VendorRequirementDetail({
    required this.kind,
    required this.id,
    required this.number,
    required this.status,
    required this.priority,
    required this.lines,
    this.quoteDeadlineAt,
    this.loadingPoint,
    this.unloadingPoint,
    this.remarks,
    this.myAllocations = const [],
  });

  factory VendorRequirementDetail.fromJson(Map<String, dynamic> j) {
    final kind = (j['kind'] as String? ?? 'PLACEMENT').toUpperCase();
    final lines = kind == 'ENQUIRY'
        ? [
            for (final l in (j['lines'] as List? ?? const []))
              if (l is Map) RequirementLine.fromJson(l.cast<String, dynamic>()),
          ]
        : [
            RequirementLine.fromJson({
              'lineNo': 1,
              'qty': j['qtyRequired'],
              'route': j['route'],
              'vehicleType': j['vehicleType'],
              'loadingAt': j['loadingAt'],
            }),
          ];
    return VendorRequirementDetail(
      kind: kind,
      id: j['id'] as String,
      number: asString(j['number']) ?? '',
      status: (j['status'] as String? ?? '').toLowerCase(),
      priority: (j['priority'] as String? ?? 'NORMAL').toUpperCase(),
      lines: lines,
      quoteDeadlineAt: asDate(j['quoteDeadlineAt']),
      loadingPoint: asString(j['loadingPoint']),
      unloadingPoint: asString(j['unloadingPoint']),
      remarks: asString(j['remarks']),
      myAllocations: [
        for (final a in (j['myAllocations'] as List? ?? const []))
          if (a is Map) MyAllocation.fromJson(a.cast<String, dynamic>()),
      ],
    );
  }

  final String kind;
  final String id;
  final String number;
  final String status;
  final String priority;
  final List<RequirementLine> lines;
  final DateTime? quoteDeadlineAt;
  final String? loadingPoint;
  final String? unloadingPoint;
  final String? remarks;
  final List<MyAllocation> myAllocations;

  bool get isEnquiry => kind == 'ENQUIRY';
  int get totalQty => lines.fold(0, (s, l) => s + l.qty);
}
