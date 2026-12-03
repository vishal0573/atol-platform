import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:dio/dio.dart';

/// Replaces the Dio error payload with a typed [Failure] and reports 426.
class ErrorMapperInterceptor extends Interceptor {
  ErrorMapperInterceptor({this.onUpgradeRequired});

  final void Function()? onUpgradeRequired;

  @override
  void onError(DioException err, ErrorInterceptorHandler handler) {
    final failure = failureFromDio(err);
    if (failure is UpgradeRequiredFailure) onUpgradeRequired?.call();
    handler.next(
      DioException(
        requestOptions: err.requestOptions,
        response: err.response,
        type: err.type,
        error: failure,
        message: err.message,
      ),
    );
  }
}
