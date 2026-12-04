import 'package:atol_mobile/core/data/api_support.dart';
import 'package:flutter/foundation.dart';

/// One login from `GET /users` (admin directory).
@immutable
class ManagedUser {
  const ManagedUser({
    required this.id,
    required this.name,
    required this.type,
    required this.active,
    this.email,
    this.mobile,
    this.roles = const [],
  });

  factory ManagedUser.fromJson(Map<String, dynamic> j) => ManagedUser(
    id: j['id'] as String,
    name: asString(j['name']) ?? asString(j['email']) ?? '-',
    type: asString(j['type']) ?? 'STAFF',
    active: j['active'] == true || j['status'] == 'ACTIVE',
    email: asString(j['email']),
    mobile: asString(j['mobile']),
    roles: [
      for (final r in (j['roles'] as List? ?? const []))
        if (r is Map && r['name'] != null) r['name'].toString(),
    ],
  );

  final String id;
  final String name;

  /// `STAFF` or `VENDOR` (a partner).
  final String type;
  final bool active;
  final String? email;
  final String? mobile;
  final List<String> roles;

  bool get isPartner => type == 'VENDOR';

  ManagedUser copyWith({bool? active}) => ManagedUser(
    id: id,
    name: name,
    type: type,
    active: active ?? this.active,
    email: email,
    mobile: mobile,
    roles: roles,
  );
}

/// One signed-in device of a user (`GET /users/:id/devices`).
@immutable
class UserDevice {
  const UserDevice({
    required this.id,
    required this.platform,
    this.appFlavor,
    this.appVersion,
    this.name,
    this.lastSeenAt,
  });

  factory UserDevice.fromJson(Map<String, dynamic> j) => UserDevice(
    id: j['id'] as String,
    platform: asString(j['platform']) ?? '',
    appFlavor: asString(j['appFlavor']),
    appVersion: asString(j['appVersion']),
    name: asString(j['name']),
    lastSeenAt: asDate(j['lastSeenAt'])?.toLocal(),
  );

  /// Row id: what `DELETE /users/:id/devices/:deviceId` expects.
  final String id;
  final String platform;
  final String? appFlavor;
  final String? appVersion;
  final String? name;
  final DateTime? lastSeenAt;
}
