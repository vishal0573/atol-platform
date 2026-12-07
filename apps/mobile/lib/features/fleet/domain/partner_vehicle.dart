import 'package:atol_mobile/core/data/api_support.dart';
import 'package:flutter/foundation.dart';

/// What the partner told ATOL about one of its vehicles (`state`).
enum PartnerAvailabilityState {
  free('AVAILABLE', 'free'),
  notAvailable('NOT_AVAILABLE', 'not_available');

  const PartnerAvailabilityState(this.api, this.key);

  /// Value the API sends.
  final String api;

  /// Key in the status table (`partner_vehicle.*`).
  final String key;

  static PartnerAvailabilityState? parse(Object? v) {
    for (final s in values) {
      if (s.api == v?.toString().toUpperCase()) return s;
    }
    return null;
  }
}

/// One of my own vehicles from `GET /vendor/vehicles` (US-M21-04).
@immutable
class PartnerVehicle {
  const PartnerVehicle({
    required this.id,
    required this.regNo,
    required this.vehicleType,
    this.blacklisted = false,
    this.verified = true,
    this.state,
    this.availableFrom,
    this.pin,
    this.placeName,
  });

  factory PartnerVehicle.fromJson(Map<String, dynamic> j) {
    final a = (j['availability'] as Map?)?.cast<String, dynamic>();
    return PartnerVehicle(
      id: j['id'] as String,
      regNo: asString(j['regNo']) ?? '',
      vehicleType: asString((j['vehicleType'] as Map?)?['name']) ?? '',
      blacklisted: j['blacklisted'] == true,
      verified: j['verified'] != false,
      state: PartnerAvailabilityState.parse(a?['state']),
      availableFrom: asDate(a?['availableFrom']),
      pin: asString(a?['pin']),
      placeName: asString(a?['placeName']),
    );
  }

  final String id;
  final String regNo;
  final String vehicleType;

  /// Blocked by ATOL: it cannot be marked free.
  final bool blacklisted;

  /// False while ATOL staff have not confirmed a vehicle the partner added:
  /// it cannot be marked free or not available yet.
  final bool verified;

  /// Null = the partner never said anything about this vehicle.
  final PartnerAvailabilityState? state;
  final DateTime? availableFrom;
  final String? pin;
  final String? placeName;
}
