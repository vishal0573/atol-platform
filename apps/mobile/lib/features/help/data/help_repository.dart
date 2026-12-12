import 'package:atol_mobile/core/data/api_support.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/data/outbox_submitter.dart';
import 'package:atol_mobile/features/help/domain/help_models.dart';
import 'package:dio/dio.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Help centre (ATOL-619): videos, helpdesk number and the guided tour. Tour
/// text and videos are saved on the phone so the tour works offline; "tour
/// finished or skipped" goes through the outbox and is also remembered on
/// the phone so it never reopens by itself.
class HelpRepository {
  HelpRepository({
    required this.dio,
    required this.cache,
    required this.submitter,
    required this.prefs,
    required this.app,
  });

  final Dio dio;
  final JsonCacheStore cache;
  final OutboxSubmitter submitter;
  final SharedPreferences prefs;

  /// `partner`, `team` or `management`.
  final String app;

  Future<Cached<List<HelpVideo>>> videos() => cache.fetch(
    key: 'help:videos',
    load: () =>
        guardApi(() async => (await dio.get<dynamic>('/help-videos')).data),
    parse: (j) => asJsonList(j).map(HelpVideo.fromJson).toList(),
  );

  /// Helpdesk phone, null when none is set.
  Future<Cached<String?>> helpdesk() => cache.fetch(
    key: 'help:helpdesk',
    load: () =>
        guardApi(() async => (await dio.get<dynamic>('/help/helpdesk')).data),
    parse: (j) => asString(asJsonMap(j)['phone']),
  );

  /// The tour for this app; null when there is none. With [force] the API
  /// returns it even when already seen (re-open from Help).
  Future<Cached<HelpTour?>> tour({bool force = false}) => cache.fetch(
    key: 'help:tour:$app${force ? ':force' : ''}',
    load: () => guardApi(
      () async => (await dio.get<dynamic>(
        '/help/tour',
        queryParameters: {'app': app, if (force) 'force': true},
      )).data,
    ),
    parse: HelpTour.fromJson,
  );

  static String _doneKey(String code, int version) =>
      'tour_done_${code}_$version';

  /// True when this phone already finished or skipped this tour version.
  bool doneHere(HelpTour t) =>
      prefs.getBool(_doneKey(t.code, t.version)) ?? false;

  /// Records the tour as done or skipped: on the phone at once, on the
  /// server through the outbox (queued when offline).
  Future<SubmitResult> finishTour(HelpTour t, {required bool skipped}) async {
    await prefs.setBool(_doneKey(t.code, t.version), true);
    return await submitter.submit(
      method: 'POST',
      path: '/help/tour/${Uri.encodeComponent(t.code)}/finish',
      body: {'status': skipped ? 'SKIPPED' : 'DONE'},
    );
  }
}
