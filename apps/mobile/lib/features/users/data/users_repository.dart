import 'package:atol_mobile/core/data/api_support.dart';
import 'package:atol_mobile/features/users/domain/user_models.dart';
import 'package:dio/dio.dart';

/// Administrator tools (US-M21-09). Online only: every call changes who can
/// get in, so none of it is queued.
class UsersRepository {
  UsersRepository({required this.dio});

  final Dio dio;

  Future<List<ManagedUser>> search(String query) => guardApi(() async {
    final res = await dio.get<dynamic>(
      '/users',
      queryParameters: {
        'page': 1,
        'pageSize': 50,
        if (query.trim().isNotEmpty) 'q': query.trim(),
      },
    );
    return asJsonList(res.data).map(ManagedUser.fromJson).toList();
  });

  Future<List<UserDevice>> devices(String userId) => guardApi(() async {
    final res = await dio.get<dynamic>('/users/$userId/devices');
    return asJsonList(res.data).map(UserDevice.fromJson).toList();
  });

  /// "Log out device": revokes that device's refresh tokens.
  Future<void> logoutDevice(String userId, String deviceRowId) => guardApi(
    () => dio.delete<dynamic>('/users/$userId/devices/$deviceRowId'),
  );

  /// "Reset access" (staff) and "Reset device" (partner): signs the user out
  /// everywhere. A partner's next OTP login registers the new device.
  Future<void> logoutEverywhere(String userId) => guardApi(
    () => dio.post<dynamic>(
      '/users/$userId/sessions/revoke',
      data: const <String, dynamic>{},
    ),
  );

  Future<void> deactivate(String userId, String reason) => guardApi(
    () => dio.post<dynamic>(
      '/users/$userId/deactivate',
      data: {'reason': reason.trim()},
    ),
  );

  Future<void> activate(String userId) => guardApi(
    () => dio.post<dynamic>(
      '/users/$userId/activate',
      data: const <String, dynamic>{},
    ),
  );

  /// Administrator reset for staff (D-86): the server sets a one-time
  /// temporary password, ends every session and returns the password once.
  /// The caller shows it and must not keep it.
  Future<String> resetPassword(String userId) => guardApi(() async {
    final res = await dio.post<dynamic>(
      '/users/$userId/reset-password',
      data: const <String, dynamic>{},
    );
    return asString(asJsonMap(res.data)['temporaryPassword']) ?? '';
  });
}
