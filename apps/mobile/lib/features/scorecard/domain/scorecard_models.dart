import 'package:atol_mobile/core/data/api_support.dart';
import 'package:flutter/foundation.dart';

num? _num(Object? v) => v is num ? v : (v is String ? num.tryParse(v) : null);

/// `GET /scorecards/me` (ScorecardsService.mine): the partner's own score,
/// rank and quote speed for the current month. Every figure can be null
/// before the first nightly calculation.
@immutable
class MyScore {
  const MyScore({
    this.periodStart,
    this.periodEnd,
    this.score,
    this.rank,
    this.asOf,
    this.quotedPct,
    this.medianResponseSec,
    this.reliabilityPct,
    this.trips = 0,
  });

  factory MyScore.fromJson(Map<String, dynamic> j) {
    final period = (j['period'] as Map?)?.cast<String, dynamic>();
    return MyScore(
      periodStart: asDate(period?['start']),
      periodEnd: asDate(period?['end']),
      score: _num(j['score'])?.toDouble(),
      rank: _num(j['rank'])?.toInt(),
      asOf: asDate(j['asOf']),
      quotedPct: _num(j['quotedPct'])?.toDouble(),
      medianResponseSec: _num(j['medianResponseSec'])?.toDouble(),
      reliabilityPct: _num(j['reliabilityPct'])?.toDouble(),
      trips: _num(j['trips'])?.toInt() ?? 0,
    );
  }

  final DateTime? periodStart;
  final DateTime? periodEnd;

  /// 0 to 100.
  final double? score;
  final int? rank;

  /// When the rank was last calculated.
  final DateTime? asOf;
  final double? quotedPct;
  final double? medianResponseSec;
  final double? reliabilityPct;
  final int trips;
}

/// One broker line of the leaderboard (no rates, no client feedback).
@immutable
class LeaderRow {
  const LeaderRow({
    required this.vendorId,
    required this.firm,
    this.rank,
    this.score,
    this.trips = 0,
  });

  factory LeaderRow.fromJson(Map<String, dynamic> j) => LeaderRow(
    vendorId: asString(j['vendorId']) ?? '',
    firm: asString(j['firm']) ?? '',
    rank: _num(j['rank'])?.toInt(),
    score: _num(j['score'])?.toDouble(),
    trips: _num(j['trips'])?.toInt() ?? 0,
  );

  final String vendorId;
  final String firm;
  final int? rank;
  final double? score;
  final int trips;
}

/// `GET /leaderboard/vendors` (ScorecardsService.leaderboard) as a partner
/// sees it: top ten plus their own position (`own`).
@immutable
class Leaderboard {
  const Leaderboard({
    required this.month,
    required this.minTrips,
    required this.top,
    this.asOf,
    this.ownRanked = false,
    this.ownRank,
    this.ownTrips = 0,
    this.ownVendorId,
    this.notRankedCount = 0,
  });

  factory Leaderboard.fromJson(Map<String, dynamic> j) {
    final own = (j['own'] as Map?)?.cast<String, dynamic>();
    return Leaderboard(
      month: asString(j['month']) ?? '',
      minTrips: _num(j['minTrips'])?.toInt() ?? 0,
      asOf: asDate(j['asOf']),
      top: [
        for (final r in (j['top'] as List?) ?? const [])
          if (r is Map) LeaderRow.fromJson(r.cast<String, dynamic>()),
      ],
      ownRanked: own?['ranked'] == true,
      ownRank: _num(own?['rank'])?.toInt(),
      ownTrips: _num(own?['trips'])?.toInt() ?? 0,
      ownVendorId: asString(own?['vendorId']),
      notRankedCount: _num(j['notRankedCount'])?.toInt() ?? 0,
    );
  }

  /// `YYYY-MM`.
  final String month;
  final int minTrips;
  final DateTime? asOf;
  final List<LeaderRow> top;
  final bool ownRanked;
  final int? ownRank;
  final int ownTrips;
  final String? ownVendorId;
  final int notRankedCount;

  /// True when the caller has an `own` block at all (partners always do).
  bool get hasOwn =>
      ownRanked || ownRank != null || ownTrips > 0 || ownVendorId != null;
}
