import 'package:atol_mobile/core/data/api_support.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/features/email/domain/email_models.dart';
import 'package:dio/dio.dart';

/// Email for managers (ATOL-509). Read-only on the phone: reply and assign
/// stay on the web. When the mailbox is not connected the API answers
/// `MAILBOX_NOT_CONNECTED` / `PROVIDER_UNAVAILABLE`; screens show a calm
/// "email is not switched on yet" card instead of an error.
class EmailRepository {
  EmailRepository({required this.dio, required this.cache});

  final Dio dio;
  final JsonCacheStore cache;

  static const digestKey = 'email:digest';

  Future<Cached<EmailDigest>> digest() => cache.fetch(
    key: digestKey,
    load: () =>
        guardApi(() async => (await dio.get<dynamic>('/email/digest')).data),
    parse: (j) => EmailDigest.fromJson(asJsonMap(j)),
  );

  /// Unanswered threads (new and in progress), overdue first. [overdue] or
  /// [urgent] narrow the list. The API filters one status per call, so both
  /// open statuses are read and merged (newest 25 of each).
  Future<List<EmailThreadRow>> threads({
    bool overdue = false,
    bool urgent = false,
  }) => guardApi(() async {
    Future<List<EmailThreadRow>> one(String status) async {
      final res = await dio.get<dynamic>(
        '/email/threads',
        queryParameters: {
          'limit': 25,
          'status': status,
          if (overdue) 'overdue': true,
          if (urgent) 'urgent': true,
        },
      );
      return asJsonList(res.data).map(EmailThreadRow.fromJson).toList();
    }

    final both = await Future.wait([one('NEW'), one('IN_PROGRESS')]);
    return mergeOpenThreads([...both[0], ...both[1]]);
  });

  Future<EmailThreadDetail> thread(String id) => guardApi(() async {
    final res = await dio.get<dynamic>('/email/threads/$id');
    return EmailThreadDetail.fromJson(asJsonMap(res.data));
  });

  /// AI summary (a suggestion). Throws `AI_*` / `PROVIDER_UNAVAILABLE`.
  Future<String> summarise(String id) => guardApi(() async {
    final res = await dio.post<dynamic>('/email/threads/$id/summarise');
    return asString(asJsonMap(res.data)['summary']) ?? '';
  });
}

/// Overdue first, then the one waiting longest on top.
List<EmailThreadRow> mergeOpenThreads(List<EmailThreadRow> rows) {
  final seen = <String>{};
  final out =
      [
        for (final r in rows)
          if (seen.add(r.id)) r,
      ]..sort((a, b) {
        if (a.overdue != b.overdue) return a.overdue ? -1 : 1;
        final at = a.slaDueAt ?? a.lastMessageAt;
        final bt = b.slaDueAt ?? b.lastMessageAt;
        if (at == null || bt == null) {
          return at == null ? (bt == null ? 0 : 1) : -1;
        }
        return at.compareTo(bt);
      });
  return out;
}
