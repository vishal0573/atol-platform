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
    this.roleCodes = const [],
    this.permissions = const {},
    this.canDecideApprovals = false,
    this.employeeId,
    this.employeeCode,
    this.designation,
    this.vendorFirm,
    this.homeBranchName,
    this.managerName,
    this.managerDesignation,
    this.backupName,
    this.delegation,
    this.minAppVersion = const {},
    this.fromCache = false,
  });

  factory MeProfile.fromJson(Map<String, dynamic> j, {bool fromCache = false}) {
    final employee = (j['employee'] as Map?)?.cast<String, dynamic>();
    final vendor = (j['vendor'] as Map?)?.cast<String, dynamic>();
    final min = (j['minAppVersion'] as Map?) ?? const {};
    final branch = (j['homeBranch'] as Map?)?.cast<String, dynamic>();
    final manager = (j['manager'] as Map?)?.cast<String, dynamic>();
    final backup = (j['backup'] as Map?)?.cast<String, dynamic>();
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
      roleCodes: [
        for (final r in (j['roles'] as List?) ?? const [])
          if (r is Map && r['code'] is String) r['code'] as String,
      ],
      permissions: {
        for (final p in (j['permissions'] as List?) ?? const [])
          if (p is String) p,
      },
      canDecideApprovals: j['canDecideApprovals'] == true,
      employeeId: employee?['id'] as String?,
      employeeCode: employee?['code'] as String?,
      designation: employee?['designation'] as String?,
      vendorFirm: vendor?['firm'] as String?,
      homeBranchName: branch?['name'] as String?,
      managerName: manager?['name'] as String?,
      managerDesignation: manager?['designation'] as String?,
      backupName: backup?['name'] as String?,
      delegation: DelegateInfo.fromJson(
        (j['currentDelegation'] as Map?)?.cast<String, dynamic>(),
      ),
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

  /// Role codes (`ADMIN`, `BRANCH_MANAGER` ...) and effective permission
  /// codes from `/me`; they only decide which menus show. The server checks
  /// every call again.
  final List<String> roleCodes;
  final Set<String> permissions;

  /// Server flag: may decide at least one kind of approval (vendor,
  /// blacklist, deadline extension, costlier quote). Shows the Approvals menu.
  final bool canDecideApprovals;
  final String? employeeId;
  final String? employeeCode;
  final String? designation;
  final String? vendorFirm;

  /// Home branch, reporting line and the delegation in force, all from `/me`.
  final String? homeBranchName;
  final String? managerName;
  final String? managerDesignation;
  final String? backupName;
  final DelegateInfo? delegation;

  /// Minimum app version per flavor key (`partner`, `team`, `management`).
  final Map<String, String> minAppVersion;

  /// True when this came from the offline cache, not the network.
  final bool fromCache;

  bool get isAdmin => type == 'STAFF' && roleCodes.contains('ADMIN');

  bool can(String permission) => permissions.contains(permission);

  /// New enquiry = create the draft and post it: needs both permissions.
  bool get canPostEnquiry => can('enquiries.create') && can('enquiries.post');

  MeProfile asCached() => MeProfile(
    id: id,
    type: type,
    name: name,
    email: email,
    mobile: mobile,
    language: language,
    roles: roles,
    roleCodes: roleCodes,
    permissions: permissions,
    canDecideApprovals: canDecideApprovals,
    employeeId: employeeId,
    employeeCode: employeeCode,
    designation: designation,
    vendorFirm: vendorFirm,
    homeBranchName: homeBranchName,
    managerName: managerName,
    managerDesignation: managerDesignation,
    backupName: backupName,
    delegation: delegation,
    minAppVersion: minAppVersion,
    fromCache: true,
  );
}

/// The delegation in force today (`currentDelegation` of `/me`).
@immutable
class DelegateInfo {
  const DelegateInfo({
    required this.name,
    this.covering = false,
    this.from,
    this.to,
  });

  /// Null when the payload has no delegation.
  static DelegateInfo? fromJson(Map<String, dynamic>? j) {
    final name = (j?['counterpart'] as Map?)?['name'] as String?;
    if (j == null || name == null) return null;
    return DelegateInfo(
      name: name,
      covering: j['role'] == 'DELEGATE',
      from: _date(j['fromAt']),
      to: _date(j['toAt']),
    );
  }

  /// The other person: who covers for me, or whom I cover for.
  final String name;

  /// True when the signed-in user is the delegate (covering for [name]).
  final bool covering;
  final DateTime? from;
  final DateTime? to;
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
