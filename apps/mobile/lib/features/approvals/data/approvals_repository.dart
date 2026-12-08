import 'package:atol_mobile/core/data/api_support.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/features/approvals/domain/approval_models.dart';
import 'package:dio/dio.dart';

/// Approvals inbox (US-M21-08). Reading works offline from the last saved
/// copy. Deciding needs a connection: a decision is never queued, because
/// the request may have been decided by someone else meanwhile.
class ApprovalsRepository {
  ApprovalsRepository({required this.dio, required this.cache});

  final Dio dio;
  final JsonCacheStore cache;

  Future<Cached<PendingApprovals>> pending() => cache.fetch(
    key: 'approvals:pending',
    load: () => guardApi(() async {
      Object? meta;
      final all = await fetchAllPages((page) async {
        final body = (await dio.get<dynamic>(
          '/approvals/pending',
          queryParameters: {'page': page, 'pageSize': 100},
        )).data;
        if (body is Map) meta = body['meta'];
        return body;
      });
      final m = meta;
      return {
        ...all,
        if (m is Map && m['truncated'] == true)
          'cappedAt': (m['limit'] as num?)?.toInt() ?? 100,
      };
    }),
    parse: (j) => PendingApprovals([
      for (final m in asJsonList(j)) ?PendingApproval.tryParse(m),
    ], cappedAt: j is Map ? (j['cappedAt'] as num?)?.toInt() : null),
  );

  Future<void> approve(PendingApproval a) => guardApi(
    () => dio.post<dynamic>(a.approvePath, data: const <String, dynamic>{}),
  );

  /// [reason] goes as `note` (blacklist) and is the vendor note too.
  Future<void> reject(PendingApproval a, String reason) => guardApi(
    () => dio.post<dynamic>(a.rejectPath, data: {'note': reason.trim()}),
  );
}
