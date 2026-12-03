import 'dart:convert';

import 'package:atol_mobile/core/config/app_config_cache.dart';
import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/features/profile/domain/models.dart';
import 'package:dio/dio.dart';

/// `/me`, `/me/devices` and the profile extras. Every method throws a
/// [Failure]. The API wraps payloads as `{ data: ... }`; both shapes work.
class MeRepository {
  MeRepository({required this.dio, required this.cache});

  final Dio dio;
  final AppConfigCache cache;

  Future<T> _guard<T>(Future<T> Function() call) async {
    try {
      return await call();
    } on DioException catch (e) {
      throw failureFrom(e);
    }
  }

  static Object? _unwrap(Object? body) =>
      body is Map && body.containsKey('data') ? body['data'] : body;

  static Map<String, dynamic> _map(Object? body) =>
      (_unwrap(body) as Map?)?.cast<String, dynamic>() ?? const {};

  static List<Map<String, dynamic>> _list(Object? body) => [
    for (final e in (_unwrap(body) as List?) ?? const [])
      if (e is Map) e.cast<String, dynamic>(),
  ];

  /// `GET /me`; stores the payload for offline use.
  Future<MeProfile> fetchMe() => _guard(() async {
    final res = await dio.get<dynamic>('/me');
    final json = _map(res.data);
    await cache.saveMeJson(jsonEncode(json));
    return MeProfile.fromJson(json);
  });

  /// Last `/me` payload seen on this phone, if any.
  MeProfile? cachedMe() {
    final raw = cache.meJson();
    if (raw == null) return null;
    try {
      return MeProfile.fromJson(
        (jsonDecode(raw) as Map).cast<String, dynamic>(),
        fromCache: true,
      );
    } on Object {
      return null;
    }
  }

  /// Manager and backup from `GET /employees/:id`.
  Future<({String? manager, String? backup})> managerOf(String employeeId) =>
      _guard(() async {
        final res = await dio.get<dynamic>('/employees/$employeeId');
        final j = _map(res.data);
        return (
          manager: (j['manager'] as Map?)?['name'] as String?,
          backup: (j['backup'] as Map?)?['name'] as String?,
        );
      });

  /// Delegate in force from `GET /employees/:id/delegations` (self allowed).
  Future<DelegateInfo?> delegateOf(String employeeId) => _guard(() async {
    final res = await dio.get<dynamic>('/employees/$employeeId/delegations');
    return ProfileExtras.delegateFrom(_list(res.data));
  });

  Future<List<DeviceInfo>> devices() => _guard(() async {
    final res = await dio.get<dynamic>('/me/devices');
    return _list(res.data).map(DeviceInfo.fromJson).toList();
  });

  /// `DELETE /me/devices/:id` (204). [id] is the row id, not the device UUID.
  Future<void> logoutDevice(String id) =>
      _guard(() => dio.delete<dynamic>('/me/devices/$id'));

  /// `PUT /me/devices/current` (204): app version and a label for the list.
  /// [fcmToken] stays null until push is set up (ATOL-324).
  Future<void> registerCurrentDevice({
    required String appVersion,
    String? name,
    String? fcmToken,
  }) => _guard(
    () => dio.put<dynamic>(
      '/me/devices/current',
      data: {
        'appVersion': appVersion,
        if (name != null && name.isNotEmpty) 'name': name,
        'fcmToken': ?fcmToken,
      },
    ),
  );
}
