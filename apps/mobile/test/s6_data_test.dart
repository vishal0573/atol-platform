// JSON fixtures mirror API payloads; const literals add no value here.
// ignore_for_file: prefer_const_literals_to_create_immutables
// Contract and data tests for Sprint 6 (scorecard, announcements, help,
// map points): payloads shaped like the API presenters, request shapes, the
// offline fallback and the outbox behaviour of read receipts and the tour.
import 'package:atol_mobile/core/db/outbox_policy.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/features/announcements/data/announcements_repository.dart';
import 'package:atol_mobile/features/geo/data/map_repository.dart';
import 'package:atol_mobile/features/geo/domain/map_points.dart';
import 'package:atol_mobile/features/help/data/help_repository.dart';
import 'package:atol_mobile/features/scorecard/data/scorecard_repository.dart';
import 'package:atol_mobile/features/scorecard/domain/scorecard_models.dart';
import 'package:dio/dio.dart';
import 'package:drift/drift.dart' show driftRuntimeOptions;
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'helpers/fake_api.dart';
import 'helpers/s5_fixtures.dart';
import 'helpers/s6_fixtures.dart';

typedef _R = ResponseBody Function(RequestOptions);

_R _ok(Object? body) =>
    (o) => jsonResponse(200, body);

_R _off() =>
    (o) => throw offline(o);

void main() {
  driftRuntimeOptions.dontWarnAboutMultipleDatabases = true;
  TestWidgetsFlutterBinding.ensureInitialized();

  group('scorecard (ATOL-604)', () {
    test('reads GET /scorecards/me: rank, score and quote speed', () async {
      final e = S5Env(routed({'GET /scorecards/me': _ok(myScoreJson())}));
      final r = await ScorecardRepository(dio: e.dio, cache: e.cache).mine();
      final s = r.value;
      expect(s.score, 72.5);
      expect(s.rank, 3);
      expect(s.medianResponseSec, 1260);
      expect(s.quotedPct, 83.3);
      expect(s.reliabilityPct, 91.7);
      expect(s.trips, 12);
      expect(s.asOf, DateTime.utc(2026, 12, 4, 20, 30));
      expect(e.adapter.requests.single.path, '/scorecards/me');
    });

    test('a partner not ranked yet has null score, rank and speed', () {
      final s = MyScore.fromJson(myScoreJson(ranked: false, noQuotes: true));
      expect(s.rank, isNull);
      expect(s.score, isNull);
      expect(s.medianResponseSec, isNull);
      expect(s.trips, 2);
    });

    test('numbers sent as strings (Decimal) are accepted', () {
      final s = MyScore.fromJson({'score': '64.2', 'rank': 2, 'trips': 7});
      expect(s.score, 64.2);
    });

    test('offline: the last saved score is shown with its time', () async {
      var up = true;
      final e = S5Env(
        routed({
          'GET /scorecards/me': (o) =>
              up ? jsonResponse(200, myScoreJson()) : throw offline(o),
        }),
      );
      final repo = ScorecardRepository(dio: e.dio, cache: e.cache);
      await repo.mine();
      up = false;
      final r = await repo.mine();
      expect(r.fromCache, isTrue);
      expect(r.value.rank, 3);
      expect(r.updatedAt, isNotNull);
    });

    test('leaderboard: top ten and own position (no rates)', () async {
      final e = S5Env(
        routed({'GET /leaderboard/vendors': _ok(leaderboardJson())}),
      );
      final b = (await ScorecardRepository(
        dio: e.dio,
        cache: e.cache,
      ).leaderboard()).value;
      expect(b.month, '2026-11');
      expect(b.top.map((r) => r.firm), [
        'Sharma Logistics',
        'Kumar Roadlines',
        'Shree Transport',
      ]);
      expect(b.ownRanked, isTrue);
      expect(b.ownRank, 3);
      expect(b.ownVendorId, 'v3');
      expect(b.notRankedCount, 4);
      expect(b.minTrips, 5);
    });

    test('leaderboard: a partner below the minimum trips is not ranked', () {
      final b = Leaderboard.fromJson(leaderboardJson(ranked: false));
      expect(b.ownRanked, isFalse);
      expect(b.ownRank, isNull);
      expect(b.ownTrips, 2);
      expect(b.hasOwn, isTrue);
    });

    test('a staff-only 403 surfaces as a forbidden failure', () async {
      final e = S5Env(
        routed({
          'GET /scorecards/me': (o) =>
              jsonResponse(403, problem('FORBIDDEN', 403)),
        }),
      );
      expect(
        ScorecardRepository(dio: e.dio, cache: e.cache).mine(),
        throwsA(isA<ForbiddenFailure>()),
      );
    });
  });

  group('announcements (ATOL-619)', () {
    test('feed: read state, unread count from meta, Hindi title', () async {
      final e = S5Env(
        routed({
          'GET /announcements': _ok(announcementFeedJson(hindi: true)),
        }),
      );
      final feed = (await AnnouncementsRepository(
        dio: e.dio,
        cache: e.cache,
        submitter: e.submitter,
      ).feed()).value;
      expect(feed.unreadCount, 2);
      expect(feed.items.map((a) => a.read), [false, false, true]);
      expect(feed.items.first.title, 'सर्दियों में नई बुकिंग का समय');
      expect(feed.items.first.requireRead, isTrue);
      expect(feed.items[1].hasAttachment, isTrue);
      expect(e.adapter.requests.first.queryParameters['pageSize'], 50);
    });

    test('opened messages are saved for offline reading', () async {
      var up = true;
      final e = S5Env(
        routed({
          'GET /announcements': _ok(announcementFeedJson()),
          'GET /announcements/a1': (o) => up
              ? jsonResponse(200, announcementDetailJson('a1'))
              : throw offline(o),
        }),
      );
      final repo = AnnouncementsRepository(
        dio: e.dio,
        cache: e.cache,
        submitter: e.submitter,
      );
      await repo.feed();
      await Future<void>.delayed(const Duration(milliseconds: 100));
      up = false;
      final d = await repo.detail('a1');
      expect(d.fromCache, isTrue);
      expect(d.value.body, startsWith('From December'));
    });

    test('read receipt online: POST /announcements/:id/read', () async {
      final e = S5Env(
        routed({
          'POST /announcements/a1/read': _ok({
            'id': 'a1',
            'read': true,
            'readAt': '2026-12-04T05:00:00.000Z',
          }),
        }),
      );
      final r = await AnnouncementsRepository(
        dio: e.dio,
        cache: e.cache,
        submitter: e.submitter,
      ).markRead('a1');
      expect(r.sent, isTrue);
      expect(e.adapter.requests.single.method, 'POST');
      expect(e.adapter.requests.single.path, '/announcements/a1/read');
      expect(e.adapter.requests.single.headers['Idempotency-Key'], isNotNull);
    });

    test('read receipt offline: queued in the outbox, sent later', () async {
      var up = false;
      final e = S5Env(
        routed({
          'POST /announcements/a1/read': (o) => up
              ? jsonResponse(200, {'id': 'a1', 'read': true})
              : throw offline(o),
        }),
      );
      final repo = AnnouncementsRepository(
        dio: e.dio,
        cache: e.cache,
        submitter: e.submitter,
      );
      final r = await repo.markRead('a1');
      expect(r.queued, isTrue);
      final unsent = await e.outbox.pending();
      expect(unsent, hasLength(1));
      expect(AnnouncementsRepository.idOfRead(unsent.single.path), 'a1');
      expect(
        outboxKindOf('POST', unsent.single.path),
        OutboxKind.announcementRead,
      );
      up = true;
      await e.outbox.flush(e.dio);
      expect(await e.outbox.pending(), isEmpty);
    });

    test('a withdrawn announcement (404) counts as done', () async {
      final e = S5Env(
        routed({
          'POST /announcements/a9/read': (o) =>
              jsonResponse(404, problem('NOT_FOUND', 404)),
        }),
      );
      final r = await AnnouncementsRepository(
        dio: e.dio,
        cache: e.cache,
        submitter: e.submitter,
      ).markRead('a9');
      expect(r.sent, isTrue);
      expect(await e.outbox.pending(), isEmpty);
    });
  });

  group('help and tour (ATOL-619)', () {
    Future<HelpRepository> repo(S5Env e, {String app = 'partner'}) async {
      SharedPreferences.setMockInitialValues({});
      return HelpRepository(
        dio: e.dio,
        cache: e.cache,
        submitter: e.submitter,
        prefs: await SharedPreferences.getInstance(),
        app: app,
      );
    }

    test('tour: asks for the app, parses steps in order', () async {
      final e = S5Env(routed({'GET /help/tour': _ok(tourJson(hindi: true))}));
      final t = (await (await repo(e)).tour()).value!;
      expect(e.adapter.requests.single.queryParameters, {'app': 'partner'});
      expect(t.code, 'tour.partner.v1');
      expect(t.show, isTrue);
      expect(t.steps.map((s) => s.n), [1, 2, 3]);
      expect(t.steps.first.text, startsWith('यहाँ ATOL'));
      expect(t.helpdeskPhone, '9811100001');
    });

    test('tour: force is sent when re-opened from Help', () async {
      final e = S5Env(routed({'GET /help/tour': _ok(tourJson())}));
      await (await repo(e, app: 'team')).tour(force: true);
      expect(e.adapter.requests.single.queryParameters, {
        'app': 'team',
        'force': true,
      });
    });

    test('no tour for this app: { tour: null }', () async {
      final e = S5Env(
        routed({
          'GET /help/tour': _ok({'tour': null}),
        }),
      );
      expect((await (await repo(e)).tour()).value, isNull);
    });

    test('tour text still works offline', () async {
      var up = true;
      final e = S5Env(
        routed({
          'GET /help/tour': (o) =>
              up ? jsonResponse(200, tourJson()) : throw offline(o),
        }),
      );
      final r = await repo(e);
      await r.tour();
      up = false;
      final c = await r.tour();
      expect(c.fromCache, isTrue);
      expect(c.value!.steps, hasLength(3));
    });

    test('skip: POST finish with SKIPPED, remembered on the phone', () async {
      final e = S5Env(
        routed({
          'GET /help/tour': _ok(tourJson()),
          'POST /help/tour/tour.partner.v1/finish': _ok({
            'code': 'tour.partner.v1',
            'status': 'SKIPPED',
            'seenAt': '2026-12-04T05:00:00.000Z',
          }),
        }),
      );
      final r = await repo(e);
      final t = (await r.tour()).value!;
      expect(r.doneHere(t), isFalse);
      final res = await r.finishTour(t, skipped: true);
      expect(res.sent, isTrue);
      final post = e.adapter.requests.last;
      expect(post.path, '/help/tour/tour.partner.v1/finish');
      expect(post.data, {'status': 'SKIPPED'});
      expect(r.doneHere(t), isTrue);
    });

    test('done offline is queued and never reopens the tour', () async {
      final e = S5Env(
        routed({
          'GET /help/tour': _ok(tourJson()),
          'POST /help/tour/tour.partner.v1/finish': _off(),
        }),
      );
      final r = await repo(e);
      final t = (await r.tour()).value!;
      final res = await r.finishTour(t, skipped: false);
      expect(res.queued, isTrue);
      expect(r.doneHere(t), isTrue);
      expect((await e.outbox.pending()).single.body, contains('DONE'));
    });

    test('videos and helpdesk number', () async {
      final e = S5Env(
        routed({
          'GET /help-videos': _ok(helpVideosJson()),
          'GET /help/helpdesk': _ok({'phone': '9811100001'}),
        }),
      );
      final r = await repo(e);
      final v = (await r.videos()).value;
      expect(v.first.url, 'https://videos.example.com/p02.mp4');
      expect(v.last.url, isNull);
      expect(v.last.hasFile, isTrue);
      expect((await r.helpdesk()).value, '9811100001');
    });

    test('no helpdesk number set: null', () async {
      final e = S5Env(
        routed({
          'GET /help/helpdesk': _ok({'phone': null}),
        }),
      );
      expect((await (await repo(e)).helpdesk()).value, isNull);
    });
  });

  group('map points (ATOL-631)', () {
    test('GET /geo/map-points: vendors, requirements, not-on-map', () async {
      final e = S5Env(routed({'GET /geo/map-points': _ok(mapPointsJson())}));
      final p = (await MapRepository(
        dio: e.dio,
        cache: e.cache,
      ).points()).value;
      expect(e.adapter.requests.single.queryParameters, {
        'kind': 'all',
        'limit': 500,
      });
      expect(p.vendors, hasLength(3));
      expect(p.requirements.map((r) => r.number), ['PL-1042', 'EN-2081']);
      expect(p.requirements.first.status, 'posted');
      expect(p.requirements.last.isEnquiry, isTrue);
      expect(p.notOnMap, 1);
    });

    test('a 403 (no maps.view) is a forbidden failure', () async {
      final e = S5Env(
        routed({
          'GET /geo/map-points': (o) =>
              jsonResponse(403, problem('FORBIDDEN', 403)),
        }),
      );
      expect(
        MapRepository(dio: e.dio, cache: e.cache).points(),
        throwsA(isA<ForbiddenFailure>()),
      );
    });

    test('nearest vendors first, distance in km', () {
      final p = MapPoints.fromJson(mapPointsJson());
      final pune = p.requirements.first.origin;
      final near = p.vendorsNear(pune);
      expect(near.map((n) => n.vendor.firm), [
        'Kumar Roadlines', // at Pune
        'Shree Transport', // Nashik, about 150 km
        'Delhi Carriers',
      ]);
      expect(near.first.km, lessThan(1));
      expect(near[1].km, closeTo(150, 20));
    });

    test('distanceKm: Mumbai to Pune is about 120 km', () {
      expect(distanceKm(19.076, 72.8777, 18.5204, 73.8567), closeTo(120, 10));
    });

    test('Maps links need no API key', () {
      final p = MapPoints.fromJson(mapPointsJson());
      final r = p.requirements.first;
      final route = mapsRouteUri(r.origin, r.destination);
      expect(route.host, 'www.google.com');
      expect(route.queryParameters['origin'], '18.5204,73.8567');
      expect(route.queryParameters['destination'], '12.9716,77.5946');
      expect(route.queryParameters.containsKey('key'), isFalse);
      expect(mapsPlaceUri(1.5, 2.5).queryParameters['query'], '1.5,2.5');
      expect(
        mapsPlaceUri(1.5, 2.5).queryParameters.containsKey('key'),
        isFalse,
      );
    });
  });
}
