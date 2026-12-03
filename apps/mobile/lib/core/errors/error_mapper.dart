import 'package:atol_mobile/core/errors/error_codes.dart';
import 'package:atol_mobile/core/errors/error_messages.g.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:dio/dio.dart';

/// Converts any thrown object into a [Failure].
Failure failureFrom(Object error) {
  if (error is Failure) return error;
  if (error is DioException) {
    final inner = error.error;
    if (inner is Failure) return inner;
    return failureFromDio(error);
  }
  return const ServerFailure();
}

/// Maps a [DioException] (RFC 7807 body or transport error) to a [Failure].
Failure failureFromDio(DioException e) {
  final response = e.response;
  if (response == null) {
    // Timeouts, DNS, refused connections and SocketException all mean the
    // request never got an answer: treat as offline.
    return const NetworkFailure();
  }
  final status = response.statusCode ?? 0;
  final body = response.data;
  String? code;
  String? requestId;
  var fieldErrors = <FieldError>[];
  var params = const <String, dynamic>{};
  if (body is Map) {
    code = body['code'] as String?;
    requestId = body['requestId'] as String?;
    final p = body['params'];
    if (p is Map) params = p.cast<String, dynamic>();
    final list = body['errors'];
    if (list is List) {
      fieldErrors = [
        for (final item in list)
          if (item is Map) FieldError.fromJson(item.cast<String, dynamic>()),
      ];
    }
  }
  if (status == 426 || code == ErrorCodes.appUpgradeRequired) {
    return UpgradeRequiredFailure(requestId: requestId);
  }
  if (status == 401) {
    return UnauthorizedFailure(code: code, requestId: requestId);
  }
  if (status == 403) {
    return ForbiddenFailure(code: code, requestId: requestId);
  }
  if (fieldErrors.isNotEmpty || code == ErrorCodes.validationFailed) {
    return ValidationFailure(
      code: code ?? ErrorCodes.validationFailed,
      requestId: requestId,
      fieldErrors: fieldErrors,
    );
  }
  if (status >= 500 || status == 0) {
    return ServerFailure(status: status, code: code, requestId: requestId);
  }
  return ClientFailure(
    status: status,
    code: code,
    requestId: requestId,
    params: params,
  );
}

/// Message the user sees, in the active language, chosen by error code
/// (so offline-queued errors render in the current language).
String failureMessage(AppLocalizations l, Failure f) {
  if (f is NetworkFailure) return l.err_network;
  final byCode = f.code == null ? null : errorMessageForCode(l, f.code!);
  if (byCode != null) return byCode;
  return switch (f) {
    NetworkFailure() => l.err_network,
    UnauthorizedFailure() => l.err_unauthenticated,
    ForbiddenFailure() => l.err_forbidden,
    ValidationFailure() => l.err_validation_failed,
    UpgradeRequiredFailure() => l.err_app_upgrade_required,
    ServerFailure() => l.err_server,
    ClientFailure() => l.err_unknown,
  };
}

/// Message for one field error: the server text (already localised from
/// Accept-Language) or the generic validation message.
String fieldErrorMessage(AppLocalizations l, FieldError e) =>
    e.message ?? l.err_validation_failed;
