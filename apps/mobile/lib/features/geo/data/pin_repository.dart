import 'package:atol_mobile/core/data/api_support.dart';
import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/features/geo/domain/pin_info.dart';
import 'package:dio/dio.dart';
import 'package:drift/drift.dart';

/// PIN -> city, district, state. A PIN seen once is stored in drift, so it
/// works offline later (ATOL-325). The saved row is used first (a PIN's
/// city does not change); the API is asked only for unknown PINs.
class PinRepository {
  PinRepository({
    required this.dio,
    required this.db,
    DateTime Function()? clock,
  }) : _now = clock ?? DateTime.now;

  final Dio dio;
  final AppDatabase db;
  final DateTime Function() _now;

  static final _valid = RegExp(r'^[1-9][0-9]{5}$');
  static bool isValid(String pin) => _valid.hasMatch(pin);

  Future<PinInfo?> cached(String pin) async {
    final row = await (db.select(
      db.pinCache,
    )..where((t) => t.pin.equals(pin))).getSingleOrNull();
    if (row == null) return null;
    return PinInfo(
      pin: row.pin,
      city: row.city,
      district: row.district,
      state: row.state,
      locationId: row.locationId,
      lat: row.lat,
      lng: row.lng,
      fromCache: true,
    );
  }

  /// Throws [NetworkFailure] when offline and the PIN is not saved, or a
  /// `ClientFailure` with code `PIN_NOT_FOUND` for an unknown PIN.
  Future<PinInfo> lookup(String pin) async {
    final hit = await cached(pin);
    if (hit != null) return hit;
    final info = await guardApi(() async {
      final res = await dio.get<dynamic>('/geo/pin/$pin');
      return PinInfo.fromJson(asJsonMap(res.data));
    });
    await db
        .into(db.pinCache)
        .insertOnConflictUpdate(
          PinCacheCompanion.insert(
            pin: info.pin,
            city: info.city,
            district: info.district,
            state: info.state,
            locationId: Value(info.locationId),
            lat: Value(info.lat),
            lng: Value(info.lng),
            fetchedAt: _now(),
          ),
        );
    return info;
  }
}
