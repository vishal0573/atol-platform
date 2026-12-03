import 'package:atol_mobile/core/data/api_support.dart';
import 'package:flutter/foundation.dart';

/// `yyyy-MM-dd` as UTC midnight so formatting in IST keeps the same day.
DateTime? _day(Object? v) {
  final d = v is String ? DateTime.tryParse(v) : null;
  return d == null ? null : DateTime.utc(d.year, d.month, d.day);
}

/// Target marker the API attaches to a rate tile (`GREEN` / `RED` / `NONE`).
@immutable
class TargetMark {
  const TargetMark({required this.status, this.targetPct, this.gapPct});

  factory TargetMark.fromJson(Map<String, dynamic> j) => TargetMark(
    status: asString(j['status']) ?? 'NONE',
    targetPct: (j['targetPct'] as num?)?.toDouble(),
    gapPct: (j['gapPct'] as num?)?.toDouble(),
  );

  final String status;
  final double? targetPct;
  final double? gapPct;

  bool get met => status == 'GREEN';
  bool get missed => status == 'RED';
}

/// One KPI tile of `GET /dashboards/management-app` (`tiles[]`).
@immutable
class DashTile {
  const DashTile({
    required this.id,
    required this.unit,
    this.value,
    this.target,
  });

  factory DashTile.fromJson(Map<String, dynamic> j) => DashTile(
    id: j['id'] as String,
    // A missing figure is `null` (shown as a dash), never a made-up zero.
    value: j['value'] as num?,
    unit: asString(j['unit']) ?? 'count',
    target: j['target'] is Map
        ? TargetMark.fromJson((j['target'] as Map).cast<String, dynamic>())
        : null,
  );

  final String id;

  /// `count`, `pct` or `paise`.
  final String unit;
  final num? value;
  final TargetMark? target;
}

/// One bar of a funnel.
@immutable
class FunnelBar {
  const FunnelBar({required this.key, required this.count});

  final String key;
  final int count;
}

/// Enquiry funnel `total` row (stages in M20 order).
@immutable
class EnquiryFunnel {
  const EnquiryFunnel({required this.stages, this.conversionPct});

  factory EnquiryFunnel.fromJson(Map<String, dynamic> j) => EnquiryFunnel(
    stages: [
      for (final s in (j['stages'] as List? ?? const []))
        if (s is Map)
          FunnelBar(
            key: s['key'] as String,
            count: (s['count'] as num?)?.toInt() ?? 0,
          ),
    ],
    conversionPct: ((j['rates'] as Map?)?['conversionPct'] as num?)?.toDouble(),
  );

  final List<FunnelBar> stages;
  final double? conversionPct;

  int get received =>
      stages.where((s) => s.key == 'received').firstOrNull?.count ?? 0;
}

/// Placement funnel `total` row.
@immutable
class PlacementFunnel {
  const PlacementFunnel({
    required this.bars,
    this.successPct,
    this.target,
  });

  factory PlacementFunnel.fromJson(Map<String, dynamic> j) => PlacementFunnel(
    bars: [
      for (final s in (j['stages'] as List? ?? const []))
        if (s is Map)
          FunnelBar(
            key: s['key'] as String,
            count: (s['count'] as num?)?.toInt() ?? 0,
          ),
    ],
    successPct: ((j['success'] as Map?)?['ratePct'] as num?)?.toDouble(),
    target: j['target'] is Map
        ? TargetMark.fromJson((j['target'] as Map).cast<String, dynamic>())
        : null,
  );

  final List<FunnelBar> bars;
  final double? successPct;
  final TargetMark? target;

  int get requested =>
      bars.where((s) => s.key == 'requested').firstOrNull?.count ?? 0;
}

/// A record behind a red item.
@immutable
class RedRow {
  const RedRow({
    required this.id,
    this.number,
    this.branch,
    this.owner,
    this.since,
  });

  factory RedRow.fromJson(Map<String, dynamic> j) => RedRow(
    id: j['id'] as String,
    number: asString(j['number']),
    branch: asString(j['branch']),
    owner: asString(j['owner']),
    since: asDate(j['since']),
  );

  final String id;
  final String? number;
  final String? branch;
  final String? owner;
  final DateTime? since;
}

/// A red group: `escalations_l2`, `rate_not_updated` or `overdue_placements`.
@immutable
class RedGroup {
  const RedGroup({
    required this.id,
    required this.count,
    required this.items,
    this.oldestAt,
  });

  factory RedGroup.fromJson(Map<String, dynamic> j) => RedGroup(
    id: j['id'] as String,
    count: (j['count'] as num?)?.toInt() ?? 0,
    oldestAt: asDate(j['oldestAt']),
    items: [
      for (final i in (j['items'] as List? ?? const []))
        if (i is Map) RedRow.fromJson(i.cast<String, dynamic>()),
    ],
  );

  final String id;
  final int count;
  final DateTime? oldestAt;
  final List<RedRow> items;

  /// Escalated items are tasks; the app has a screen for those only.
  bool get opensTask => id == 'escalations_l2';
}

/// `GET /dashboards/management-app`. Blocks the role may not see are absent
/// from the response, so every field here is optional.
@immutable
class ManagementDashboard {
  const ManagementDashboard({
    required this.tiles,
    required this.redItems,
    this.generatedAt,
    this.periodFrom,
    this.periodTo,
    this.enquiryFunnel,
    this.placementFunnel,
  });

  factory ManagementDashboard.fromJson(Map<String, dynamic> j) {
    final sections = (j['sections'] as Map?)?.cast<String, dynamic>() ?? {};
    final ef = sections['enquiryFunnel'];
    final pf = sections['placementFunnel'];
    return ManagementDashboard(
      generatedAt: asDate(j['generatedAt']),
      periodFrom: _day((j['period'] as Map?)?['from']),
      periodTo: _day((j['period'] as Map?)?['to']),
      tiles: [
        for (final t in (j['tiles'] as List? ?? const []))
          if (t is Map) DashTile.fromJson(t.cast<String, dynamic>()),
      ],
      enquiryFunnel: ef is Map
          ? EnquiryFunnel.fromJson(ef.cast<String, dynamic>())
          : null,
      placementFunnel: pf is Map
          ? PlacementFunnel.fromJson(pf.cast<String, dynamic>())
          : null,
      redItems: [
        for (final r in (j['redItems'] as List? ?? const []))
          if (r is Map) RedGroup.fromJson(r.cast<String, dynamic>()),
      ],
    );
  }

  final DateTime? generatedAt;

  /// Period the funnel figures cover (IST calendar days, `yyyy-MM-dd`).
  final DateTime? periodFrom;
  final DateTime? periodTo;
  final List<DashTile> tiles;
  final EnquiryFunnel? enquiryFunnel;
  final PlacementFunnel? placementFunnel;
  final List<RedGroup> redItems;

  DashTile? tile(String id) => tiles.where((t) => t.id == id).firstOrNull;
}
