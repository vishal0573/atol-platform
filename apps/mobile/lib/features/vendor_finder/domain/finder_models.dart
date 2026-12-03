import 'package:atol_mobile/core/data/api_support.dart';
import 'package:flutter/foundation.dart';

/// Why a vendor cannot be messaged on WhatsApp (`contact.whatsapp.reason`).
enum WaReason { noNumber, optedOut }

/// One ranked vendor of `GET /analytics/vendor-finder`. Rates exist only when
/// the API sent them (permission `rates.view`); the phone number is never in
/// this list, only whether one exists (`phoneAvailable`).
@immutable
class FinderVendor {
  const FinderVendor({
    required this.vendorId,
    required this.firm,
    required this.rank,
    required this.trips,
    this.baseCity,
    this.score,
    this.lowSample = false,
    this.nearby = false,
    this.viaRoute,
    this.blacklisted = false,
    this.lastTripAt,
    this.lowestPaise,
    this.averagePaise,
    this.lastPaise,
    this.hasContact = false,
    this.phoneAvailable = false,
    this.whatsappAvailable = false,
    this.whatsappReason,
  });

  factory FinderVendor.fromJson(Map<String, dynamic> j) {
    final contact = (j['contact'] as Map?)?.cast<String, dynamic>();
    final wa = (contact?['whatsapp'] as Map?)?.cast<String, dynamic>();
    return FinderVendor(
      vendorId: j['vendorId'] as String,
      firm: asString(j['firm']) ?? '',
      rank: (j['rank'] as num?)?.toInt() ?? 0,
      trips: (j['trips'] as num?)?.toInt() ?? 0,
      baseCity: asString(j['baseCity']),
      score: (j['score'] as num?)?.toDouble(),
      lowSample: j['lowSample'] == true,
      nearby: j['nearby'] == true,
      viaRoute: asString((j['viaRoute'] as Map?)?['label']),
      blacklisted: j['blacklisted'] == true,
      lastTripAt: asDate(j['lastTripAt']),
      lowestPaise: (j['lowestPaise'] as num?)?.toInt(),
      averagePaise: (j['averagePaise'] as num?)?.toInt(),
      lastPaise: (j['lastPaise'] as num?)?.toInt(),
      hasContact: contact != null,
      phoneAvailable: contact?['phoneAvailable'] == true,
      whatsappAvailable: wa?['available'] == true,
      whatsappReason: switch (wa?['reason']) {
        'NO_NUMBER' => WaReason.noNumber,
        'OPTED_OUT' => WaReason.optedOut,
        _ => null,
      },
    );
  }

  final String vendorId;
  final String firm;
  final int rank;
  final int trips;
  final String? baseCity;

  /// Reliability score 0-100.
  final double? score;
  final bool lowSample;
  final bool nearby;
  final String? viaRoute;
  final bool blacklisted;
  final DateTime? lastTripAt;
  final int? lowestPaise;
  final int? averagePaise;
  final int? lastPaise;

  /// The caller may contact vendors (`contactVisible`): buttons are shown.
  final bool hasContact;
  final bool phoneAvailable;
  final bool whatsappAvailable;
  final WaReason? whatsappReason;

  bool get hasRates =>
      lowestPaise != null || averagePaise != null || lastPaise != null;
}

@immutable
class FinderResult {
  const FinderResult({
    required this.vendors,
    required this.ratesVisible,
    required this.contactVisible,
  });

  factory FinderResult.fromBody(Object? body) => FinderResult(
    vendors: asJsonList(body).map(FinderVendor.fromJson).toList(),
    ratesVisible: body is Map && body['ratesVisible'] == true,
    contactVisible: body is Map && body['contactVisible'] == true,
  );

  final List<FinderVendor> vendors;
  final bool ratesVisible;
  final bool contactVisible;
}

enum ContactChannel { call, whatsapp }

/// Answer of `POST .../contact`: the number to use (audited on the server).
@immutable
class ContactReveal {
  const ContactReveal({this.phone, this.whatsapp, this.blacklisted = false});

  factory ContactReveal.fromJson(Map<String, dynamic> j) => ContactReveal(
    phone: asString(j['phone']),
    whatsapp: asString(j['whatsapp']),
    blacklisted: j['blacklisted'] == true,
  );

  final String? phone;
  final String? whatsapp;
  final bool blacklisted;
}
