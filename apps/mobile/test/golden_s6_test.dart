// Screenshot (golden) tests for the Sprint 6 screens: my score, leaderboard,
// announcements inbox and message, help, guided tour, map list and near the
// pick-up. EN and HI at 100% and 130% text. Each case also asserts: no
// overflow, no truncated text, 48dp touch targets, no label drawn over a
// field value.
//
// Regenerate: flutter test --update-goldens test/golden_s6_test.dart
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

typedef _Routes = Map<String, ResponseBody Function(RequestOptions)>;

class _Case {
  const _Case(
    this.name,
    this.flavor,
    this.build,
    this.routes, {
    this.height = 900,
    this.unsent = const [],
    this.after,
  });

  final String name;
  final Flavor flavor;
  final Widget Function() build;
  final _Routes Function(String lang) routes;
  final double height;
  final List<OutboxEntry> unsent;

  /// Steps to run after the screen settled (taps) before the screenshot.
  final Future<void> Function(WidgetTester t, String lang)? after;
}

ResponseBody Function(RequestOptions) _ok(Object? body) =>
    (o) => jsonResponse(200, body);

OutboxEntry _readEntry(String id) => OutboxEntry(
  id: 'e$id',
  idempotencyKey: 'e$id',
  method: 'POST',
  path: '/announcements/$id/read',
  createdAt: DateTime.utc(2026, 12, 3, 5),
  attempts: 0,
  status: OutboxStatus.pending,
  lastError: 'NETWORK',
);

Future<void> _pump(WidgetTester t) async {
  await t.pump(const Duration(milliseconds: 600));
  await t.pump(const Duration(milliseconds: 600));
  await t.pump(const Duration(milliseconds: 600));
}

Future<void> _tapNext(WidgetTester t, String lang) async {
  await t.tap(find.text(lang == 'hi' ? 'आगे' : 'Next'));
  await _pump(t);
}

// Type is obvious from the parser; the lint cannot see it.
// ignore: specify_nonobvious_property_types
final _pune = MapPoints.fromJson(mapPointsJson()).requirements.first;

final _cases = <_Case>[
  _Case(
    'score',
    Flavor.partner,
    () => const MyScoreScreen(),
    (lang) => {'GET /scorecards/me': _ok(myScoreJson())},
    height: 1250,
  ),
  _Case(
    'score_unranked',
    Flavor.partner,
    () => const MyScoreScreen(),
    (lang) => {
      'GET /scorecards/me': _ok(myScoreJson(ranked: false, noQuotes: true)),
    },
    height: 1250,
  ),
  _Case(
    'leaderboard',
    Flavor.partner,
    () => const LeaderboardScreen(),
    (lang) => {'GET /leaderboard/vendors': _ok(leaderboardJson())},
    height: 1000,
  ),
  _Case(
    'leaderboard_unranked',
    Flavor.partner,
    () => const LeaderboardScreen(),
    (lang) => {'GET /leaderboard/vendors': _ok(leaderboardJson(ranked: false))},
    height: 1000,
  ),
  _Case(
    'announcements',
    Flavor.partner,
    () => const AnnouncementsScreen(),
    (lang) => {
      'GET /announcements': _ok(announcementFeedJson(hindi: lang == 'hi')),
    },
    unsent: [_readEntry('a3')],
  ),
  _Case(
    'announcement_detail',
    Flavor.partner,
    () => const AnnouncementDetailScreen(id: 'a1'),
    (lang) => {
      'GET /announcements/a1': _ok(
        announcementDetailJson('a1', hindi: lang == 'hi', attachment: true),
      ),
      'POST /announcements/a1/read': (o) => throw offline(o),
    },
    height: 800,
    unsent: [_readEntry('a1')],
  ),
  _Case(
    'help',
    Flavor.team,
    () => const HelpScreen(),
    (lang) => {
      'GET /help-videos': _ok(helpVideosJson()),
      'GET /help/helpdesk': _ok({'phone': '9811100001'}),
      'GET /help/tour': _ok(tourJson()),
    },
  ),
  _Case(
    'tour_first',
    Flavor.partner,
    () => const TourScreen(),
    (lang) => {'GET /help/tour': _ok(tourJson(hindi: lang == 'hi'))},
    height: 700,
  ),
  _Case(
    'tour_last',
    Flavor.partner,
    () => const TourScreen(),
    (lang) => {'GET /help/tour': _ok(tourJson(hindi: lang == 'hi'))},
    height: 800,
    after: (t, lang) async {
      await _tapNext(t, lang);
      await _tapNext(t, lang);
    },
  ),
  _Case(
    'map_list',
    Flavor.team,
    () => const MapScreen(),
    (lang) => {'GET /geo/map-points': _ok(mapPointsJson())},
  ),
  _Case(
    'nearby',
    Flavor.team,
    () => NearbyScreen(requirement: _pune),
    (lang) => {
      'GET /geo/map-points': _ok(mapPointsJson()),
      'GET /fleet/own': _ok(fleetJson()),
    },
    height: 1300,
  ),
];

void main() {
  driftRuntimeOptions.dontWarnAboutMultipleDatabases = true;
  setUpAll(loadAppFonts);

  for (final c in _cases) {
    for (final lang in ['en', 'hi']) {
      for (final scale in [1.0, 1.3]) {
        final tag = '${c.name}_${lang}_${(scale * 100).round()}';
        testWidgets('golden + a11y: $tag', (t) async {
          t.view
            ..physicalSize = Size(360 * 2, c.height * 2)
            ..devicePixelRatio = 2;
          addTearDown(t.view.reset);
          final env = S5Env(routed(c.routes(lang)), flavor: c.flavor.name);
          await pumpApp(
            t,
            c.build(),
            flavor: c.flavor,
            language: lang,
            textScale: scale,
            overrides: <Override>[
              tokenStoreProvider.overrideWithValue(
                MemoryTokenStore()
                  ..refresh = 'r'
                  ..name = 'Ramesh Kumar',
              ),
              offlineProvider.overrideWith((ref) => Stream.value(false)),
              unsentEntriesProvider.overrideWith(
                (ref) => Stream.value(c.unsent),
              ),
              ...s5Overrides(env),
              ...s6Overrides(env, app: c.flavor.name),
            ],
          );
          // Pump in steps so every async block settles before the shot.
          await _pump(t);
          await c.after?.call(t, lang);

          expect(t.takeException(), isNull, reason: 'overflow / build error');
          expectNoTruncation(t);
          expectTouchTargets(t);
          expectNoFieldOverlap(t);
          await expectLater(
            find.byType(MaterialApp),
            matchesGoldenFile('goldens/s6_$tag.png'),
          );
        });
      }
    }
  }
}
