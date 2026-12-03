import 'package:atol_mobile/core/data/api_support.dart';
import 'package:flutter/foundation.dart';

/// Own-fleet availability keys of the master status table (`fleet_vehicle.*`).
enum FleetStatus {
  available('AVAILABLE', 'available'),
  onTrip('ON_TRIP', 'on_trip'),
  maintenance('MAINTENANCE', 'maintenance');

  const FleetStatus(this.api, this.key);

  /// Value the API sends and accepts.
  final String api;

  /// Key in the status table.
  final String key;

  static FleetStatus parse(Object? v) => FleetStatus.values.firstWhere(
    (s) => s.api == v?.toString().toUpperCase(),
    orElse: () => FleetStatus.available,
  );
}

@immutable
class FleetVehicle {
  const FleetVehicle({
    required this.id,
    required this.regNo,
    required this.vehicleType,
    required this.status,
    this.location,
    this.stale = false,
    this.lastUpdatedAt,
  });

  factory FleetVehicle.fromJson(Map<String, dynamic> j) => FleetVehicle(
    id: j['id'] as String,
    regNo: asString(j['regNo']) ?? '',
    vehicleType: asString((j['vehicleType'] as Map?)?['name']) ?? '',
    status: FleetStatus.parse(j['effectiveStatus'] ?? j['status']),
    location: asString((j['currentLocation'] as Map?)?['name']),
    stale: j['stale'] == true,
    lastUpdatedAt: asDate(j['lastUpdatedAt']),
  );

  final String id;
  final String regNo;
  final String vehicleType;
  final FleetStatus status;
  final String? location;

  /// No status update for a long while: ask the user to confirm.
  final bool stale;
  final DateTime? lastUpdatedAt;
}
