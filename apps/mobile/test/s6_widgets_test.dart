// Widget tests for the Sprint 6 mobile screens (score, leaderboard,
// announcements, help, tour, map list, near the pick-up). Each one runs the
// real repository over a fake HTTP adapter, so it also checks the request.
import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/storage/token_store.dart';
import 'package:atol_mobile/features/announcements/presentation/announcement_detail_screen.dart';
import 'package:atol_mobile/features/announcements/presentation/announcements_screen.dart';
import 'package:atol_mobile/features/geo/domain/map_points.dart';
import 'package:atol_mobile/features/geo/presentation/map_screen.dart';
import 'package:atol_mobile/features/geo/presentation/nearby_screen.dart';
import 'package:atol_mobile/features/help/presentation/help_screen.dart';
import 'package:atol_mobile/features/help/presentation/tour_screen.dart';
import 'package:atol_mobile/features/scorecard/presentation/leaderboard_screen.dart';
import 'package:atol_mobile/features/scorecard/presentation/my_score_screen.dart';
import 'package:dio/dio.dart';
import 'package:drift/drift.dart' show driftRuntimeOptions;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';

import 'helpers/a11y_checks.dart';
import 'helpers/fake_api.dart';
import 'helpers/pump_app.dart';
import 'helpers/s5_fixtures.dart';
import 'helpers/s5_overrides.dart';
import 'helpers/s6_fixtures.dart';

typedef _R = ResponseBody Function(RequestOptions);

_R _ok(Object? body) =>
    (o) => jsonResponse(200, body);

Future<void> _settle(WidgetTester t) async {
  await t.pump(const Duration(milliseconds: 600));
  await t.pump(const Duration(milliseconds: 600));
}

Future<S5Env> _open(
  WidgetTester t,
  Widget screen,
  Map<String, _R> routes, {
  Flavor flavor = Flavor.partner,
  String language = 'en',
  double scale = 1,
  FakeLauncher? launcher,
  List<OutboxEntry> unsent = const [],
  bool offlineNow = false,
}) async {
  t.view
    ..physicalSize = const Size(720, 2400)
    ..devicePixelRatio = 2;
  addTearDown(t.view.reset);
  final e = S5Env(routed(routes), flavor: flavor.name);
  await pumpApp(
    t,
    screen,
    flavor: flavor,
    language: language,
    textScale: scale,
    overrides: <Override>[
      tokenStoreProvider.overrideWithValue(MemoryTokenStore()..refresh = 'r'),
      offlineProvider.overrideWith((ref) => Stream.value(offlineNow)),
      unsentEntriesProvider.overrideWith((ref) => Stream.value(unsent)),
      ...s5Overrides(e, launcher: launcher),
      ...s6Overrides(e, app: flavor.name),
    ],
  );
  await _settle(t);
  return e;
}

OutboxEntry _entry(String path) => OutboxEntry(
  id: 'x',
  idempotencyKey: 'x',
  method: 'POST',
  path: path,
  createdAt: DateTime.utc(2026, 12, 3, 5),
  attempts: 0,
  status: OutboxStatus.pending,
  lastError: 'NETWORK',
);

void main() {
  driftRuntimeOptions.dontWarnAboutMultipleDatabases = true;
  setUpAll(loadAppFonts);

  group('my score (ATOL-604)', () {
    testWidgets('shows score, rank and quote speed with units', (t) async {
      await _open(t, const MyScoreScreen(), {
        'GET /scorecards/me': _ok(myScoreJson()),
      });
      expect(find.text('72.5'), findsOneWidget);
      expect(find.text('Rank 3'), findsOneWidget);
      expect(find.text('You usually reply in 21 min'), findsOneWidget);
      expect(find.text('83.3%'), findsOneWidget);
      expect(find.text('Top 10 brokers'), findsOneWidget);
      expectTouchTargets(t);
    });

    testWidgets('not ranked yet: says so and why', (t) async {
      await _open(t, const MyScoreScreen(), {
        'GET /scorecards/me': _ok(myScoreJson(ranked: false, noQuotes: true)),
      });
      expect(find.text('Not ranked yet'), findsOneWidget);
      expect(find.text('No quotes sent yet this month'), findsOneWidget);
      expect(find.text('Not available yet'), findsWidgets);
    });

    testWidgets('Hindi labels', (t) async {
      await _open(t, const MyScoreScreen(), {
        'GET /scorecards/me': _ok(myScoreJson()),
      }, language: 'hi');
      expect(find.text('रैंक 3'), findsOneWidget);
      expect(
        find.text('आप आमतौर पर 21 मिनट में जवाब देते हैं'),
        findsOneWidget,
      );
    });

    testWidgets('offline with a saved answer: shows last updated', (t) async {
      final e = S5Env(
        routed({'GET /scorecards/me': (o) => throw offline(o)}),
        flavor: 'partner',
      );
      await e.cache.put('scorecard:me', myScoreJson());
      t.view
        ..physicalSize = const Size(720, 2400)
        ..devicePixelRatio = 2;
      addTearDown(t.view.reset);
      await pumpApp(
        t,
        const MyScoreScreen(),
        overrides: [
          offlineProvider.overrideWith((ref) => Stream.value(true)),
          ...s6Overrides(e),
        ],
      );
      await _settle(t);
      expect(find.textContaining('Saved data. Last updated'), findsOneWidget);
      expect(find.text('Rank 3'), findsOneWidget);
    });

    testWidgets('error shows retry', (t) async {
      await _open(t, const MyScoreScreen(), {
        'GET /scorecards/me': (o) => throw offline(o),
      });
      expect(find.text('Try again'), findsOneWidget);
    });

    testWidgets('403 shows permission denied', (t) async {
      await _open(t, const MyScoreScreen(), {
        'GET /scorecards/me': (o) =>
            jsonResponse(403, problem('FORBIDDEN', 403)),
      });
      expect(find.text('You do not have access'), findsOneWidget);
    });
  });

  group('leaderboard', () {
    testWidgets('top ten with my row marked, no rates', (t) async {
      await _open(t, const LeaderboardScreen(), {
        'GET /leaderboard/vendors': _ok(leaderboardJson()),
      });
      expect(find.text('Sharma Logistics'), findsOneWidget);
      expect(find.text('Your rank this month: 3'), findsOneWidget);
      expect(find.text('You'), findsOneWidget);
      expect(find.textContaining('₹'), findsNothing);
      expect(
        find.text('4 more brokers are not ranked yet (too few trips).'),
        findsOneWidget,
      );
    });

    testWidgets('not ranked: shows trips and the minimum', (t) async {
      await _open(t, const LeaderboardScreen(), {
        'GET /leaderboard/vendors': _ok(leaderboardJson(ranked: false)),
      });
      expect(
        find.text('Not ranked yet. You have 2 trips; 5 are needed.'),
        findsOneWidget,
      );
    });

    testWidgets('empty month', (t) async {
      await _open(t, const LeaderboardScreen(), {
        'GET /leaderboard/vendors': _ok({
          'month': '2026-11',
          'minTrips': 5,
          'top': <Object>[],
          'notRankedCount': 0,
        }),
      });
      expect(find.text('No ranking yet'), findsOneWidget);
    });
  });

  group('announcements (ATOL-619)', () {
    testWidgets('partner sees the announcement in Hindi', (t) async {
      await _open(
        t,
        const AnnouncementsScreen(),
        {'GET /announcements': _ok(announcementFeedJson(hindi: true))},
        language: 'hi',
      );
      expect(find.text('सर्दियों में नई बुकिंग का समय'), findsOneWidget);
      expect(find.text('ज़रूर पढ़ें'), findsOneWidget);
      expect(find.text('नई'), findsNWidgets(2));
      expect(find.text('पढ़ ली'), findsOneWidget);
    });

    testWidgets('a receipt waiting in the outbox shows as read', (t) async {
      await _open(
        t,
        const AnnouncementsScreen(),
        {'GET /announcements': _ok(announcementFeedJson())},
        unsent: [_entry('/announcements/a1/read')],
      );
      expect(find.text('New'), findsOneWidget); // a2 only
      expect(find.text('Read'), findsNWidgets(2)); // a1 (queued) and a3
    });

    testWidgets('empty inbox', (t) async {
      await _open(t, const AnnouncementsScreen(), {
        'GET /announcements': _ok({
          'data': <Object>[],
          'meta': {'unreadCount': 0},
        }),
      });
      expect(find.text('No announcements'), findsOneWidget);
    });

    testWidgets('opening a message sends the read receipt', (t) async {
      final e = await _open(t, const AnnouncementDetailScreen(id: 'a1'), {
        'GET /announcements/a1': _ok(announcementDetailJson('a1')),
        'POST /announcements/a1/read': _ok({'id': 'a1', 'read': true}),
      });
      expect(find.textContaining('From December'), findsOneWidget);
      final post = e.adapter.requests.where((r) => r.method == 'POST').single;
      expect(post.path, '/announcements/a1/read');
    });

    testWidgets('already read: no receipt is sent again', (t) async {
      final e = await _open(t, const AnnouncementDetailScreen(id: 'a1'), {
        'GET /announcements/a1': _ok(announcementDetailJson('a1', read: true)),
      });
      expect(e.adapter.requests.where((r) => r.method == 'POST'), isEmpty);
    });

    testWidgets('offline: saved message opens and the receipt is queued', (
      t,
    ) async {
      final e = S5Env(
        routed({
          'GET /announcements/a1': (o) => throw offline(o),
          'POST /announcements/a1/read': (o) => throw offline(o),
        }),
        flavor: 'partner',
      );
      await e.cache.put('announcements:a1', announcementDetailJson('a1'));
      t.view
        ..physicalSize = const Size(720, 2400)
        ..devicePixelRatio = 2;
      addTearDown(t.view.reset);
      await pumpApp(
        t,
        const AnnouncementDetailScreen(id: 'a1'),
        overrides: [
          offlineProvider.overrideWith((ref) => Stream.value(true)),
          unsentEntriesProvider.overrideWith(
            (ref) => Stream.value([_entry('/announcements/a1/read')]),
          ),
          ...s6Overrides(e),
        ],
      );
      await _settle(t);
      expect(find.textContaining('From December'), findsOneWidget);
      expect(find.text('Not sent - will send when online'), findsOneWidget);
      expect(await e.outbox.pending(), hasLength(1));
      expect(
        find.text('Marked as read. It will be sent when you are online.'),
        findsOneWidget,
      );
    });

    testWidgets('offline and never saved: says it needs internet', (t) async {
      await _open(
        t,
        const AnnouncementDetailScreen(id: 'a7'),
        {'GET /announcements/a7': (o) => throw offline(o)},
        offlineNow: true,
      );
      expect(
        find.text(
          'Not opened yet. Connect to the internet to read this message.',
        ),
        findsOneWidget,
      );
    });

    testWidgets('attachment note is shown, not a broken link', (t) async {
      await _open(t, const AnnouncementDetailScreen(id: 'a2'), {
        'GET /announcements/a2': _ok(
          announcementDetailJson('a2', read: true, attachment: true),
        ),
      });
      expect(find.textContaining('has an attachment'), findsOneWidget);
    });
  });

  group('help and tour (ATOL-619)', () {
    Map<String, _R> helpRoutes() => {
      'GET /help-videos': _ok(helpVideosJson()),
      'GET /help/helpdesk': _ok({'phone': '9811100001'}),
      'GET /help/tour': _ok(tourJson()),
    };

    testWidgets('Call helpdesk opens the dialler', (t) async {
      final l = FakeLauncher();
      await _open(t, const HelpScreen(), helpRoutes(), launcher: l);
      await t.tap(find.text('Call helpdesk'));
      await _settle(t);
      expect(l.opened.single.toString(), 'tel:+919811100001');
      expectTouchTargets(t);
    });

    testWidgets('a hosted video opens its link', (t) async {
      final l = FakeLauncher();
      await _open(t, const HelpScreen(), helpRoutes(), launcher: l);
      await t.tap(find.text('1 मिनट में कोटेशन भेजें'));
      await _settle(t);
      expect(l.opened.single.toString(), 'https://videos.example.com/p02.mp4');
    });

    testWidgets('an uploaded-file-only video says it cannot play here', (
      t,
    ) async {
      final l = FakeLauncher();
      await _open(t, const HelpScreen(), helpRoutes(), launcher: l);
      await t.ensureVisible(find.text('What if there is no internet'));
      await t.tap(find.text('What if there is no internet'));
      await _settle(t);
      expect(l.opened, isEmpty);
      expect(
        find.text('This video cannot be played in the app yet.'),
        findsOneWidget,
      );
    });

    testWidgets('offline: video says it needs internet', (t) async {
      final l = FakeLauncher();
      await _open(
        t,
        const HelpScreen(),
        helpRoutes(),
        launcher: l,
        offlineNow: true,
      );
      await t.tap(find.text('1 मिनट में कोटेशन भेजें'));
      await _settle(t);
      expect(l.opened, isEmpty);
      expect(find.text('This video needs internet.'), findsOneWidget);
    });

    testWidgets('no tour for this app: the replay button is hidden', (t) async {
      await _open(t, const HelpScreen(), {
        ...helpRoutes(),
        'GET /help/tour': _ok({'tour': null}),
      });
      expect(find.text('Show the tour again'), findsNothing);
    });

    testWidgets('tour: Next steps through, last step offers help', (t) async {
      final l = FakeLauncher();
      await _open(
        t,
        const TourScreen(),
        {
          ...helpRoutes(),
          'POST /help/tour/tour.partner.v1/finish': _ok({
            'code': 'tour.partner.v1',
            'status': 'DONE',
          }),
        },
        launcher: l,
        language: 'hi',
      );
      expect(find.text('चरण 1 / 3'), findsOneWidget);
      expect(find.text('छोड़ें'), findsOneWidget);
      await t.tap(find.text('आगे'));
      await _settle(t);
      expect(find.text('चरण 2 / 3'), findsOneWidget);
      await t.tap(find.text('आगे'));
      await _settle(t);
      expect(find.text('चरण 3 / 3'), findsOneWidget);
      expect(find.text('छोड़ें'), findsNothing);
      await t.tap(find.text('हेल्पडेस्क को कॉल करें'));
      await _settle(t);
      expect(l.opened.single.toString(), 'tel:+919811100001');
      expectTouchTargets(t);
    });

    testWidgets('tour can be skipped: SKIPPED is sent', (t) async {
      final e = await _open(t, const TourScreen(), {
        ...helpRoutes(),
        'POST /help/tour/tour.partner.v1/finish': _ok({
          'code': 'tour.partner.v1',
          'status': 'SKIPPED',
        }),
      });
      await t.tap(find.text('Skip'));
      await _settle(t);
      final post = e.adapter.requests.where((r) => r.method == 'POST').single;
      expect(post.data, {'status': 'SKIPPED'});
    });

    testWidgets('tour finished on the last step: DONE is sent', (t) async {
      final e = await _open(t, const TourScreen(), {
        ...helpRoutes(),
        'POST /help/tour/tour.partner.v1/finish': _ok({
          'code': 'tour.partner.v1',
          'status': 'DONE',
        }),
      });
      await t.tap(find.text('Next'));
      await _settle(t);
      await t.tap(find.text('Next'));
      await _settle(t);
      await t.tap(find.text('Done'));
      await _settle(t);
      final post = e.adapter.requests.where((r) => r.method == 'POST').single;
      expect(post.data, {'status': 'DONE'});
    });
  });

  group('map and near the pick-up (ATOL-631)', () {
    Map<String, _R> mapRoutes() => {
      'GET /geo/map-points': _ok(mapPointsJson()),
      'GET /fleet/own': _ok(fleetJson()),
    };

    testWidgets('list fallback says the map is not switched on', (t) async {
      await _open(
        t,
        const MapScreen(),
        mapRoutes(),
        flavor: Flavor.team,
      );
      expect(find.text('Map is not switched on yet'), findsOneWidget);
      expect(find.text('Placement  PL-1042'), findsOneWidget);
      expect(find.text('Enquiry  EN-2081'), findsOneWidget);
      expect(find.text('1 without a location'), findsOneWidget);
    });

    testWidgets('403 without maps.view shows permission denied', (t) async {
      await _open(
        t,
        const MapScreen(),
        {
          'GET /geo/map-points': (o) =>
              jsonResponse(403, problem('FORBIDDEN', 403)),
        },
        flavor: Flavor.team,
      );
      expect(find.text('You do not have access'), findsOneWidget);
    });

    testWidgets('near the pick-up: own free fleet at the place + vendors', (
      t,
    ) async {
      final l = FakeLauncher();
      final req = MapPoints.fromJson(mapPointsJson()).requirements.first;
      await _open(
        t,
        NearbyScreen(requirement: req),
        mapRoutes(),
        flavor: Flavor.team,
        launcher: l,
      );
      expect(find.text('Own vehicles at Pune'), findsOneWidget);
      expect(find.text('MH12 AB 1234'), findsOneWidget);
      expect(find.text('MH12 CD 5678'), findsOneWidget);
      expect(find.text('MH14 EF 9012'), findsNothing); // on a trip
      expect(find.text('MH15 GH 3456'), findsNothing); // in Nashik
      expect(find.textContaining('Kumar Roadlines'), findsOneWidget);
      await t.tap(find.text('Open in Maps app'));
      await _settle(t);
      expect(l.opened.single.host, 'www.google.com');
      expect(l.opened.single.path, '/maps/dir/');
      expectTouchTargets(t);
    });

    testWidgets('no free own vehicle at the place', (t) async {
      final req = MapPoints.fromJson(mapPointsJson()).requirements.last;
      await _open(
        t,
        NearbyScreen(requirement: req),
        mapRoutes(),
        flavor: Flavor.team,
      );
      expect(find.text('No free own vehicle at Mumbai.'), findsOneWidget);
    });
  });
}
