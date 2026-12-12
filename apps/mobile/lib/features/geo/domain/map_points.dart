import 'dart:math' as math;

import 'package:atol_mobile/core/data/api_support.dart';
import 'package:flutter/foundation.dart';

double? _d(Object? v) => v is num ? v.toDouble() : null;

/// A place with coordinates (a route end or a vendor base).
@immutable
class GeoSpot {
  const GeoSpot({required this.name, required this.lat, required this.lng});

  static GeoSpot? fromJson(Object? j) {
    if (j is! Map) return null;
    final lat = _d(j['lat']);
    final lng = _d(j['lng']);
    if (lat == null || lng == null) return null;
    return GeoSpot(name: asString(j['name']) ?? '', lat: lat, lng: lng);
  }

  final String name;
  final double lat;
  final double lng;
}

/// Straight-line distance in km between two points (haversine).
double distanceKm(double lat1, double lng1, double lat2, double lng2) {
  const earthKm = 6371.0088;
  double rad(double d) => d * math.pi / 180;
  final dLat = rad(lat2 - lat1);
  final dLng = rad(lng2 - lng1);
  final a =
      math.pow(math.sin(dLat / 2), 2) +
      math.cos(rad(lat1)) *
          math.cos(rad(lat2)) *
          math.pow(math.sin(dLng / 2), 2);
  return 2 * earthKm * math.asin(math.min(1, math.sqrt(a)));
}

/// A vendor pinned at its base location (`vendors[]` of `GET /geo/map-points`).
/// The API never sends rates here.
@immutable
class MapVendor {
  const MapVendor({
    required this.id,
    required this.firm,
    required this.type,
    required this.lat,
    required this.lng,
    this.score,
    this.location,
  });

  factory MapVendor.fromJson(Map<String, dynamic> j) => MapVendor(
    id: j['id'] as String,
    firm: asString(j['firm']) ?? '',
    type: asString(j['type']) ?? '',
    score: _d(j['score']),
    location: asString(j['location']),
    lat: _d(j['lat']) ?? 0,
    lng: _d(j['lng']) ?? 0,
  );

  final String id;
  final String firm;

  /// `OWNER`, `BROKER` or `BROKER_OWNER`.
  final String type;
  final double? score;
  final String? location;
  final double lat;
  final double lng;
}

/// An open enquiry or placement with both route ends on the map.
@immutable
class MapRequirement {
  const MapRequirement({
    required this.kind,
    required this.id,
    required this.number,
    required this.status,
    required this.origin,
    required this.destination,
  });

  static MapRequirement? fromJson(Map<String, dynamic> j) {
    final o = GeoSpot.fromJson(j['origin']);
    final d = GeoSpot.fromJson(j['destination']);
    if (o == null || d == null) return null;
    return MapRequirement(
      kind: asString(j['kind']) ?? 'PLACEMENT',
      id: j['id'] as String,
      number: asString(j['number']) ?? '',
      status: (asString(j['status']) ?? '').toLowerCase(),
      origin: o,
      destination: d,
    );
  }

  /// `ENQUIRY` or `PLACEMENT`.
  final String kind;
  final String id;
  final String number;

  /// Lower-case status key for the master status table.
  final String status;
  final GeoSpot origin;
  final GeoSpot destination;

  bool get isEnquiry => kind == 'ENQUIRY';
}

/// `GET /geo/map-points` (MapsPointsService.points).
@immutable
class MapPoints {
  const MapPoints({
    required this.vendors,
    required this.requirements,
    required this.notOnMap,
  });

  factory MapPoints.fromJson(Object? body) {
    final j = asJsonMap(body);
    return MapPoints(
      vendors: [
        for (final v in (j['vendors'] as List?) ?? const [])
          if (v is Map) MapVendor.fromJson(v.cast<String, dynamic>()),
      ],
      requirements: [
        for (final r in (j['requirements'] as List?) ?? const [])
          if (r is Map) ?MapRequirement.fromJson(r.cast<String, dynamic>()),
      ],
      notOnMap: ((j['notOnMap'] as List?) ?? const []).length,
    );
  }

  final List<MapVendor> vendors;
  final List<MapRequirement> requirements;

  /// How many rows had no coordinates (listed by the API as `notOnMap`).
  final int notOnMap;

  /// Vendors sorted by straight-line distance from [spot], nearest first.
  List<({MapVendor vendor, double km})> vendorsNear(
    GeoSpot spot, {
    int max = 20,
  }) {
    final all = [
      for (final v in vendors)
        (vendor: v, km: distanceKm(spot.lat, spot.lng, v.lat, v.lng)),
    ]..sort((a, b) => a.km.compareTo(b.km));
    return all.take(max).toList();
  }
}

/// Link that opens a place in the phone's Maps app. Needs no API key.
Uri mapsPlaceUri(double lat, double lng) => Uri.https(
  'www.google.com',
  '/maps/search/',
  {'api': '1', 'query': '$lat,$lng'},
);

/// Link that opens driving directions between two places in the Maps app.
Uri mapsRouteUri(GeoSpot from, GeoSpot to) =>
    Uri.https('www.google.com', '/maps/dir/', {
      'api': '1',
      'origin': '${from.lat},${from.lng}',
      'destination': '${to.lat},${to.lng}',
      'travelmode': 'driving',
    });
