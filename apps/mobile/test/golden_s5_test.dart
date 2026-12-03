// Screenshot (golden) tests for the Sprint 5 screens: management overview
// (full and calm), unanswered emails, email thread summary, vendor finder
// (start, results), unsent items. EN and HI at 100% and 130% text. Each case
// also asserts: no overflow, no truncated text, 48dp touch targets, no label
// drawn over a field value.
//
// Regenerate: flutter test --update-goldens test/golden_s5_test.dart
import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/storage/token_store.dart';
import 'package:atol_mobile/features/dashboard/presentation/management_home_screen.dart';
import 'package:atol_mobile/features/email/presentation/email_list_screen.dart';
import 'package:atol_mobile/features/email/presentation/email_thread_screen.dart';
import 'package:atol_mobile/features/enquiries/domain/pick_option.dart';
import 'package:atol_mobile/features/outbox/presentation/outbox_screen.dart';
import 'package:atol_mobile/features/vendor_finder/presentation/vendor_finder_screen.dart';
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

typedef _Routes = Map<String, ResponseBody Function(RequestOptions)>;

class _Case {
  const _Case(
    this.name,
    this.flavor,
    this.build,
    this.routes, {
    this.height = 900,
    this.unsent = const [],
  });

  final String name;
  final Flavor flavor;
  final Widget Function() build;
  final _Routes Function(String lang) routes;
  final double height;
  final List<OutboxEntry> unsent;
}

OutboxEntry _entry(
  String id,
  String path, {
  OutboxStatus status = OutboxStatus.pending,
  String? error,
  String method = 'POST',
}) => OutboxEntry(
  id: id,
  idempotencyKey: id,
  method: method,
  path: path,
  createdAt: DateTime.utc(2026, 12, 3, 5),
  attempts: 0,
  status: status,
  lastError: error,
);

ResponseBody Function(RequestOptions) _ok(Object? body) =>
    (o) => jsonResponse(200, body);

ResponseBody Function(RequestOptions) _err(String code, int status) =>
    (o) => jsonResponse(status, problem(code, status));

/// Hindi variants of the free text the API would send in the user language.
Map<String, dynamic> _threadHi(bool hi) {
  final d = threadDetailJson(
    'th-1',
    summary: hi
        ? 'ग्राहक आज ही मुंबई से दिल्ली का रेट चाहता है।'
        : 'The client wants the Mumbai to Delhi rate today.',
  );
  return d;
}

final _cases = <_Case>[
  _Case(
    'mgmt_home',
    Flavor.management,
    () => const ManagementHomeScreen(),
    (lang) => {
      'GET /dashboards/management-app': _ok(managementAppJson()),
      'GET /ai/briefing': _ok(briefingRowJson(lang: lang)),
      'GET /email/digest': _ok(digestJson()),
    },
    height: 2750,
    unsent: [
      _entry('a', '/tasks/t1/acknowledge', error: 'NETWORK'),
      _entry(
        'b',
        '/vendor/quotes',
        status: OutboxStatus.failed,
        error: 'QUOTE_DEADLINE_PASSED',
      ),
    ],
  ),
  _Case(
    'mgmt_home_calm',
    Flavor.management,
    () => const ManagementHomeScreen(),
    (lang) => {
      'GET /dashboards/management-app': _ok(
        managementAppJson(withRed: false, withPlacements: false),
      ),
      'GET /ai/briefing': _err('AI_DISABLED', 503),
      'GET /email/digest': _err('MAILBOX_NOT_CONNECTED', 422),
    },
    height: 2300,
  ),
  _Case(
    'email_list',
    Flavor.management,
    () => const EmailListScreen(),
    (lang) => {
      'GET /email/threads': (o) => jsonResponse(200, {
        'data': [
          threadRowJson('th-1', overdue: true, urgency: 'HIGH'),
          threadRowJson(
            'th-2',
            subject: lang == 'hi'
                ? 'गाड़ी का रेट चाहिए'
                : 'Vehicle rate needed for Pune',
            status: 'IN_PROGRESS',
          ),
          threadRowJson('th-3', subject: 'Payment reminder', urgency: 'HIGH'),
        ],
        'meta': {'nextCursor': null, 'limit': 25},
      }),
    },
    height: 1200,
  ),
  _Case(
    'email_thread',
    Flavor.management,
    () => const EmailThreadScreen(id: 'th-1'),
    (lang) => {
      'GET /email/threads/th-1': _ok(_threadHi(lang == 'hi')),
    },
    height: 1500,
  ),
  _Case(
    'finder_start',
    Flavor.team,
    VendorFinderScreen.new,
    (lang) => {},
    height: 700,
  ),
  _Case(
    'finder_results',
    Flavor.team,
    () => const VendorFinderScreen(
      initialRoute: PickOption(id: 'r1', label: 'Mumbai to Delhi'),
      initialVehicleType: PickOption(id: 'vt1', label: '32 ft MXL'),
    ),
    (lang) => {
      'GET /analytics/vendor-finder': _ok(
        finderJson([
          finderRowJson(1, 'Kumar Roadlines'),
          finderRowJson(
            2,
            'Shree Transport',
            wa: false,
            waReason: 'OPTED_OUT',
            nearby: true,
            lowSample: true,
          ),
          finderRowJson(3, 'No Phone Carriers', phone: false, wa: false),
        ]),
      ),
    },
    height: 2900,
  ),
  _Case(
    'outbox',
    Flavor.partner,
    OutboxScreen.new,
    (lang) => {},
    height: 1500,
    unsent: [
      _entry('a', '/vendor/quotes', error: 'NETWORK'),
      _entry(
        'b',
        '/tasks/t1/acknowledge',
        status: OutboxStatus.failed,
        error: 'FORBIDDEN',
      ),
      _entry(
        'c',
        '/vendor/quotes',
        status: OutboxStatus.failed,
        error: 'QUOTE_DEADLINE_PASSED',
      ),
    ],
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
          final env = S5Env(
            routed(c.routes(lang)),
            flavor: c.flavor.name,
          );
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
            ],
          );
          // Pump in steps so every async block settles before the shot.
          await t.pump(const Duration(milliseconds: 600));
          await t.pump(const Duration(milliseconds: 600));
          await t.pump(const Duration(milliseconds: 600));

          expect(t.takeException(), isNull, reason: 'overflow / build error');
          expectNoTruncation(t);
          expectTouchTargets(t);
          expectNoFieldOverlap(t);
          await expectLater(
            find.byType(MaterialApp),
            matchesGoldenFile('goldens/s5_$tag.png'),
          );
        });
      }
    }
  }
}
