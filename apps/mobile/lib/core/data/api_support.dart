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

/// Reads every page of an offset-paginated list (`?page=&pageSize=`, answered
/// as `{ data, meta: { page, totalPages } }`) and returns one merged body.
/// Stops at the last page or after [maxPages] so a huge list cannot hang a
/// phone on a slow network.
Future<Map<String, dynamic>> fetchAllPages(
  Future<Object?> Function(int page) loadPage, {
  int maxPages = 5,
}) async {
  final items = <Object?>[];
  var page = 1;
  var totalPages = 1;
  while (page <= totalPages && page <= maxPages) {
    final body = await loadPage(page);
    final list = unwrapData(body);
    if (list is List) items.addAll(list);
    final meta = body is Map ? body['meta'] : null;
    totalPages = meta is Map ? (meta['totalPages'] as num?)?.toInt() ?? 1 : 1;
    page++;
  }
  return {'data': items};
}
