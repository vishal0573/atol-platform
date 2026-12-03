import 'package:atol_mobile/core/errors/error_codes.dart';
import 'package:flutter/foundation.dart';

/// One field-level validation problem from `errors[]` (RFC 7807 body).
@immutable
class FieldError {
  const FieldError({
    required this.field,
    required this.code,
    this.message,
    this.params = const {},
  });

  factory FieldError.fromJson(Map<String, dynamic> json) => FieldError(
    field: json['field'] as String? ?? '',
    code: json['code'] as String? ?? 'INVALID_FORMAT',
    message: json['message'] as String?,
    params: (json['params'] as Map?)?.cast<String, dynamic>() ?? const {},
  );

  final String field;
  final String code;
  final String? message;
  final Map<String, dynamic> params;
}

/// Typed failure every repository throws instead of raw Dio errors.
@immutable
sealed class Failure implements Exception {
  const Failure({this.code, this.requestId, this.params = const {}});

  /// Stable API error code (see [ErrorCodes]); a pseudo code for transport.
  final String? code;
  final String? requestId;

  /// Business parameters of the problem (`params`), e.g. `warnings` and `duplicates`.
  final Map<String, dynamic> params;

  /// A string list inside [params] (empty when absent), e.g. `duplicates`.
  List<String> paramList(String key) {
    final v = params[key];
    return v is List ? [for (final x in v) x.toString()] : const [];
  }
}

/// No connectivity, timeout or DNS failure: offline state, safe to queue.
class NetworkFailure extends Failure {
  const NetworkFailure() : super(code: 'NETWORK');
}

/// 401: not signed in, expired session, wrong OTP or password.
class UnauthorizedFailure extends Failure {
  const UnauthorizedFailure({super.code, super.requestId});
}

/// 403: signed in but not allowed (permission-denied state).
class ForbiddenFailure extends Failure {
  const ForbiddenFailure({super.code, super.requestId});
}

/// 400/422 with `errors[]`.
class ValidationFailure extends Failure {
  const ValidationFailure({
    super.code,
    super.requestId,
    this.fieldErrors = const [],
  });

  final List<FieldError> fieldErrors;

  FieldError? forField(String field) {
    for (final e in fieldErrors) {
      if (e.field == field) return e;
    }
    return null;
  }
}

/// 426: this app version is too old.
class UpgradeRequiredFailure extends Failure {
  const UpgradeRequiredFailure({super.requestId})
    : super(code: ErrorCodes.appUpgradeRequired);
}

/// Other 4xx business rejections (404, 409, 410, 422 business, 429).
class ClientFailure extends Failure {
  const ClientFailure({
    required this.status,
    super.code,
    super.requestId,
    super.params,
  });

  final int status;

  /// True when retrying the same request later can succeed (429).
  bool get retryable => status == 429;
}

/// 5xx or an unreadable response.
class ServerFailure extends Failure {
  const ServerFailure({this.status, super.code, super.requestId});

  final int? status;
}
