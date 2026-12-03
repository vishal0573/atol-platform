import 'package:flutter/foundation.dart';

DateTime? _date(Object? v) =>
    v is String ? DateTime.tryParse(v)?.toLocal() : null;

/// `GET /me` as far as the mobile apps need it (ATOL-205).
@immutable
class MeProfile {
  const MeProfile({
    required this.id,
    required this.type,
    required this.name,
    required this.language,
    this.email,
    this.mobile,
    this.roles = const [],
    this.employeeId,
    this.employeeCode,
    this.designation,
    this.vendorFirm,
    this.minAppVersion = const {},
    this.fromCache = false,
  });

  factory MeProfile.fromJson(Map<String, dynamic> j, {bool fromCache = false}) {
    final employee = (j['employee'] as Map?)?.cast<String, dynamic>();
    final vendor = (j['vendor'] as Map?)?.cast<String, dynamic>();
    final min = (j['minAppVersion'] as Map?) ?? const {};
    return MeProfile(
      id: j['id'] as String? ?? '',
      type: j['type'] as String? ?? '',
      name: j['name'] as String? ?? '',
      email: j['email'] as String?,
      mobile: j['mobile'] as String?,
      language: j['language'] as String? ?? 'en',
      roles: [
        for (final r in (j['roles'] as List?) ?? const [])
          if (r is Map && r['name'] is String) r['name'] as String,
      ],
      employeeId: employee?['id'] as String?,
      employeeCode: employee?['code'] as String?,
      designation: employee?['designation'] as String?,
      vendorFirm: vendor?['firm'] as String?,
      minAppVersion: {
        for (final e in min.entries)
          if (e.value is String) e.key.toString(): e.value as String,
      },
      fromCache: fromCache,
    );
  }

  final String id;

  /// `STAFF` or `VENDOR`.
  final String type;
  final String name;
  final String? email;
  final String? mobile;
  final String language;
  final List<String> roles;
  final String? employeeId;
  final String? employeeCode;
  final String? designation;
  final String? vendorFirm;

  /// Minimum app version per flavor key (`partner`, `team`, `management`).
  final Map<String, String> minAppVersion;

  /// True when this came from the offline cache, not the network.
  final bool fromCache;

  MeProfile asCached() => MeProfile(
    id: id,
    type: type,
    name: name,
    email: email,
    mobile: mobile,
    language: language,
    roles: roles,
    employeeId: employeeId,
    employeeCode: employeeCode,
    designation: designation,
    vendorFirm: vendorFirm,
    minAppVersion: minAppVersion,
    fromCache: true,
  );
}

/// An employee delegation in force (who covers while the user is away).
@immutable
class DelegateInfo {
  const DelegateInfo({required this.name, this.from, this.to});

  final String name;
  final DateTime? from;
  final DateTime? to;
}

/// Reporting manager, backup and the delegate in force (Team / Management).
/// Each part is null when the API did not allow or return it.
@immutable
class ProfileExtras {
  const ProfileExtras({this.managerName, this.backupName, this.delegate});

  final String? managerName;
  final String? backupName;
  final DelegateInfo? delegate;

  static DelegateInfo? delegateFrom(List<Map<String, dynamic>> rows) {
    for (final r in rows) {
      if (r['inForce'] == true) {
        final d = (r['delegate'] as Map?)?.cast<String, dynamic>();
        final name = d?['name'] as String?;
        if (name != null) {
          return DelegateInfo(
            name: name,
            from: _date(r['fromAt']),
            to: _date(r['toAt']),
          );
        }
      }
    }
    return null;
  }
}

/// One signed-in device from `GET /me/devices`.
@immutable
class DeviceInfo {
  const DeviceInfo({
    required this.id,
    required this.platform,
    required this.current,
    this.appFlavor,
    this.appVersion,
    this.name,
    this.lastSeenAt,
  });

  factory DeviceInfo.fromJson(Map<String, dynamic> j) => DeviceInfo(
    id: j['id'] as String,
    platform: j['platform'] as String? ?? '',
    appFlavor: j['appFlavor'] as String?,
    appVersion: j['appVersion'] as String?,
    name: j['name'] as String?,
    lastSeenAt: _date(j['lastSeenAt']),
    current: j['current'] == true,
  );

  /// Row id: the one `DELETE /me/devices/:id` expects.
  final String id;
  final String platform;
  final String? appFlavor;
  final String? appVersion;
  final String? name;
  final DateTime? lastSeenAt;
  final bool current;
}
