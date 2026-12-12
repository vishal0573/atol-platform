import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/features/profile/domain/account_deletion.dart';
import 'package:dio/dio.dart';

/// The account-deletion calls. Online only: nothing here is queued in the
/// outbox. Every method throws a `Failure`.
abstract class AccountDeletionRepository {
  /// Latest request, or null when the user never asked.
  Future<AccountDeletionRequest?> latest();

  /// Asks for the account to be deleted (`reason` is optional).
  Future<AccountDeletionRequest> request({String? reason});

  /// Cancels a request that is still `REQUESTED`.
  Future<void> cancel();
}

class ApiAccountDeletionRepository implements AccountDeletionRepository {
  ApiAccountDeletionRepository(this.dio);

  final Dio dio;

  static const _path = '/me/account-deletion';

  Future<T> _guard<T>(Future<T> Function() call) async {
    try {
      return await call();
    } on DioException catch (e) {
      throw failureFrom(e);
    }
  }

  static Map<String, dynamic>? _map(Object? body) {
    final inner = body is Map && body.containsKey('data') ? body['data'] : body;
    return inner is Map ? inner.cast<String, dynamic>() : null;
  }

  @override
  Future<AccountDeletionRequest?> latest() => _guard(() async {
    final res = await dio.get<dynamic>(_path);
    final json = res.statusCode == 204 ? null : _map(res.data);
    return json == null ? null : AccountDeletionRequest.fromJson(json);
  });

  @override
  Future<AccountDeletionRequest> request({String? reason}) => _guard(() async {
    final trimmed = reason?.trim();
    final res = await dio.post<dynamic>(
      _path,
      data: {if (trimmed != null && trimmed.isNotEmpty) 'reason': trimmed},
    );
    return AccountDeletionRequest.fromJson(_map(res.data) ?? const {});
  });

  @override
  Future<void> cancel() => _guard(() async {
    await dio.delete<dynamic>(_path);
  });
}
