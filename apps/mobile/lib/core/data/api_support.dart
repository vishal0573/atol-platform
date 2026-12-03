import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:dio/dio.dart';

/// Shared helpers for repositories: the API wraps payloads as `{ data: ... }`
/// (lists add `meta`); both wrapped and bare shapes are accepted.
Object? unwrapData(Object? body) =>
    body is Map && body.containsKey('data') ? body['data'] : body;

Map<String, dynamic> asJsonMap(Object? body) =>
    (unwrapData(body) as Map?)?.cast<String, dynamic>() ?? const {};

List<Map<String, dynamic>> asJsonList(Object? body) => [
  for (final e in (unwrapData(body) as List?) ?? const [])
    if (e is Map) e.cast<String, dynamic>(),
];

/// Runs [call] and converts any Dio error to a typed `Failure`.
Future<T> guardApi<T>(Future<T> Function() call) async {
  try {
    return await call();
  } on DioException catch (e) {
    throw failureFrom(e);
  }
}

String? asString(Object? v) {
  if (v == null) return null;
  final s = v.toString();
  return s.isEmpty ? null : s;
}

DateTime? asDate(Object? v) => v is String ? DateTime.tryParse(v) : null;
