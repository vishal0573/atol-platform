import 'package:flutter/foundation.dart';

/// Result of a PIN lookup (`GET /geo/pin/:pin`).
@immutable
class PinInfo {
  const PinInfo({
    required this.pin,
    required this.city,
    required this.district,
    required this.state,
    this.locationId,
    this.lat,
    this.lng,
    this.fromCache = false,
  });

  factory PinInfo.fromJson(Map<String, dynamic> j) => PinInfo(
    pin: j['pin'] as String,
    city: (j['city'] as String?) ?? '',
    district: (j['district'] as String?) ?? '',
    state: (j['state'] as String?) ?? '',
    locationId: j['locationId'] as String?,
    lat: (j['lat'] as num?)?.toDouble(),
    lng: (j['lng'] as num?)?.toDouble(),
  );

  final String pin;
  final String city;
  final String district;
  final String state;
  final String? locationId;
  final double? lat;
  final double? lng;

  /// True when the answer came from the table saved on the phone.
  final bool fromCache;
}
