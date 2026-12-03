import 'package:atol_mobile/core/data/api_support.dart';
import 'package:flutter/foundation.dart';

/// When the vehicles can be had.
enum QuoteAvailability {
  now('NOW'),
  fromDate('FROM_DATE'),
  notAvailable('NOT_AVAILABLE');

  const QuoteAvailability(this.api);

  final String api;

  static QuoteAvailability parse(String? v) => values.firstWhere(
    (e) => e.api == v,
    orElse: () => QuoteAvailability.now,
  );
}

/// The vendor's own quote (`presentVendorQuote` on the API). Never carries
/// benchmarks, other vendors or who selected it.
@immutable
class MyQuote {
  const MyQuote({
    required this.id,
    required this.status,
    required this.ratePaise,
    required this.qtyAvailable,
    required this.availability,
    required this.revisionNo,
    this.enquiryLineId,
    this.availableAt,
    this.remarks,
    this.isLate = false,
    this.locked = false,
    this.receivedAt,
    this.requirement,
  });

  factory MyQuote.fromJson(Map<String, dynamic> j) {
    final req = j['requirement'];
    return MyQuote(
      id: j['id'] as String,
      status: (j['status'] as String? ?? 'SUBMITTED').toUpperCase(),
      ratePaise: (j['ratePaise'] as num? ?? j['totalPaise'] as num? ?? 0)
          .toInt(),
      qtyAvailable: (j['qtyAvailable'] as num?)?.toInt() ?? 1,
      availability: QuoteAvailability.parse(j['availability'] as String?),
      revisionNo: (j['revisionNo'] as num?)?.toInt() ?? 1,
      enquiryLineId: asString(j['enquiryLineId']),
      availableAt: asDate(j['availableAt']),
      remarks: asString(j['remarks']),
      isLate: j['isLate'] == true,
      locked: j['locked'] == true,
      receivedAt: asDate(j['receivedAt']),
      requirement: req is Map
          ? QuoteRequirementRef.fromJson(req.cast<String, dynamic>())
          : null,
    );
  }

  final String id;

  /// SUBMITTED, SELECTED, NOT_SELECTED, WITHDRAWN, DECLINED or EXPIRED.
  final String status;

  /// Rate per vehicle in paise.
  final int ratePaise;
  final int qtyAvailable;
  final QuoteAvailability availability;
  final int revisionNo;
  final String? enquiryLineId;
  final DateTime? availableAt;
  final String? remarks;
  final bool isLate;
  final bool locked;
  final DateTime? receivedAt;
  final QuoteRequirementRef? requirement;

  bool get isLive => status == 'SUBMITTED';

  /// Key in the master status table (`quote.*`): a revised live quote shows
  /// "revised".
  String get statusKey => switch (status) {
    'SUBMITTED' => revisionNo > 1 ? 'revised' : 'submitted',
    'SELECTED' => 'selected',
    'NOT_SELECTED' => 'not_selected',
    'WITHDRAWN' => 'withdrawn',
    'DECLINED' => 'declined',
    _ => 'expired',
  };
}

/// The requirement a quote in "My quotes" belongs to.
@immutable
class QuoteRequirementRef {
  const QuoteRequirementRef({
    required this.kind,
    required this.id,
    required this.number,
    this.quoteDeadlineAt,
  });

  factory QuoteRequirementRef.fromJson(Map<String, dynamic> j) =>
      QuoteRequirementRef(
        kind: (j['kind'] as String? ?? 'PLACEMENT').toUpperCase(),
        id: j['id'] as String? ?? '',
        number: asString(j['number']) ?? '',
        quoteDeadlineAt: asDate(j['quoteDeadlineAt']),
      );

  final String kind;
  final String id;
  final String number;
  final DateTime? quoteDeadlineAt;

  String get pathKind => kind == 'ENQUIRY' ? 'enquiry' : 'placement';
}

/// `GET /vendor/quotes/for/:kind/:id`: my quotes on one requirement, whether
/// quoting is still open and my own last rate (never other vendors').
@immutable
class QuoteContext {
  const QuoteContext({
    required this.quotes,
    required this.open,
    this.quoteDeadlineAt,
    this.lastRatePaise,
    this.lastRateAt,
  });

  factory QuoteContext.fromJson(Map<String, dynamic> j) {
    final hint = j['lastRateHint'];
    return QuoteContext(
      quotes: [
        for (final q in (j['quotes'] as List? ?? const []))
          if (q is Map) MyQuote.fromJson(q.cast<String, dynamic>()),
      ],
      open: j['open'] == true,
      quoteDeadlineAt: asDate(j['quoteDeadlineAt']),
      lastRatePaise: hint is Map ? (hint['totalPaise'] as num?)?.toInt() : null,
      lastRateAt: hint is Map ? asDate(hint['at']) : null,
    );
  }

  final List<MyQuote> quotes;
  final bool open;
  final DateTime? quoteDeadlineAt;
  final int? lastRatePaise;
  final DateTime? lastRateAt;

  MyQuote? byId(String id) => quotes.where((q) => q.id == id).firstOrNull;

  /// My live quote on [lineId] (or the only one).
  MyQuote? liveFor(String? lineId) => quotes
      .where((q) => q.isLive && (lineId == null || q.enquiryLineId == lineId))
      .firstOrNull;
}

/// What the person typed on the quote form.
@immutable
class QuoteDraft {
  const QuoteDraft({
    required this.ratePaise,
    required this.qty,
    required this.availability,
    this.availableAt,
    this.remarks,
    this.enquiryLineId,
  });

  final int ratePaise;
  final int qty;
  final QuoteAvailability availability;
  final DateTime? availableAt;
  final String? remarks;
  final String? enquiryLineId;

  Map<String, dynamic> toBody() => {
    'ratePaise': ratePaise,
    'qtyAvailable': qty,
    'availability': availability.api,
    if (availability == QuoteAvailability.fromDate && availableAt != null)
      'availableAt': availableAt!.toUtc().toIso8601String(),
    if (remarks != null && remarks!.trim().isNotEmpty)
      'remarks': remarks!.trim(),
  };
}

/// A listed vendor of a requirement (staff picker).
@immutable
class RecipientVendor {
  const RecipientVendor({
    required this.vendorId,
    required this.firm,
    this.type,
  });

  final String vendorId;
  final String firm;
  final String? type;
}
