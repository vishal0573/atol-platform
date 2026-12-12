// Widget tests for the Sprint 5 mobile screens. Each one runs the real
// repository over a fake HTTP adapter, so it also checks the request sent.
import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/db/outbox_repository.dart';
import 'package:atol_mobile/core/storage/token_store.dart';
import 'package:atol_mobile/core/widgets/voice_note_field.dart';
import 'package:atol_mobile/features/ai/presentation/translate_toggle.dart';
import 'package:atol_mobile/features/briefing/presentation/briefing_card.dart';
import 'package:atol_mobile/features/dashboard/presentation/management_home_screen.dart';
import 'package:atol_mobile/features/email/presentation/email_card.dart';
import 'package:atol_mobile/features/email/presentation/email_list_screen.dart';
import 'package:atol_mobile/features/email/presentation/email_thread_screen.dart';
import 'package:atol_mobile/features/enquiries/domain/pick_option.dart';
import 'package:atol_mobile/features/outbox/presentation/outbox_screen.dart';
import 'package:atol_mobile/features/outbox/presentation/outbox_status_bar.dart';
import 'package:atol_mobile/features/vendor_finder/presentation/vendor_finder_screen.dart';
import 'package:dio/dio.dart';
import 'package:drift/drift.dart' show driftRuntimeOptions;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

import 'helpers/a11y_checks.dart';
import 'helpers/fake_api.dart';
import 'helpers/pump_app.dart';
import 'helpers/s5_fixtures.dart';
import 'helpers/s5_overrides.dart';

class _Outbox extends Mock implements OutboxRepository {}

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

Future<void> _settle(WidgetTester t) async {
  await t.pump(const Duration(milliseconds: 600));
  await t.pump(const Duration(milliseconds: 600));
}

void main() {
  driftRuntimeOptions.dontWarnAboutMultipleDatabases = true;
  setUpAll(loadAppFonts);

  group('vendor finder (ATOL-523)', () {
    final finderRoutes = <String, ResponseBody Function(RequestOptions)>{
      'GET /analytics/vendor-finder': (o) => jsonResponse(
        200,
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
    };

    Future<(S5Env, FakeLauncher)> open(
      WidgetTester t,
      Map<String, ResponseBody Function(RequestOptions)> extra, {
      bool accepts = true,
    }) async {
      t.view
        ..physicalSize = const Size(720, 2400)
        ..devicePixelRatio = 2;
      addTearDown(t.view.reset);
      final e = S5Env(routed({...finderRoutes, ...extra}), flavor: 'team');
      final launcher = FakeLauncher(accepts: accepts);
      await pumpApp(
        t,
        const VendorFinderScreen(
          initialRoute: PickOption(id: 'r1', label: 'Mumbai → Delhi'),
          initialVehicleType: PickOption(id: 'vt1', label: '32 ft MXL'),
        ),
        flavor: Flavor.team,
        overrides: [...s5Overrides(e, launcher: launcher)],
      );
      await _settle(t);
      return (e, launcher);
    }

    ResponseBody contactOk(RequestOptions o) {
      final ch = (o.data as Map)['channel'];
      return jsonResponse(200, {
        'vendorId': 'v1',
        'channel': ch,
        'phone': ch == 'CALL' ? '9811100001' : null,
        'whatsapp': ch == 'WHATSAPP' ? '919811100001' : null,
        'blacklisted': false,
      });
    }

    testWidgets('lists vendors cheapest first and never shows a number', (
      t,
    ) async {
      await open(t, {});
      expect(find.text('Kumar Roadlines'), findsOneWidget);
      expect(find.text('Shree Transport'), findsOneWidget);
      expect(find.text('₹79,000'), findsOneWidget); // lowest of vendor 1
      expect(find.textContaining('98111'), findsNothing);
      expect(find.text('Nearby route: Mumbai - Surat'), findsOneWidget);
      expect(find.text('Few trips, treat with care'), findsOneWidget);
      expectTouchTargets(t);
    });

    testWidgets('Call reveals first (audited), then opens the dialler', (
      t,
    ) async {
      final (e, launcher) = await open(t, {
        'POST /analytics/vendor-finder/v1/contact': contactOk,
      });
      await t.tap(find.text('Call').first);
      await _settle(t);
      final post = e.adapter.requests.last;
      expect(post.method, 'POST');
      expect(post.path, '/analytics/vendor-finder/v1/contact');
      expect(post.data, {
        'channel': 'CALL',
        'routeId': 'r1',
        'vehicleTypeId': 'vt1',
      });
      expect(launcher.opened.single.toString(), 'tel:+919811100001');
      expect(find.textContaining('98111'), findsNothing);
    });

    testWidgets('WhatsApp opens wa.me with the revealed number', (t) async {
      final (_, launcher) = await open(t, {
        'POST /analytics/vendor-finder/v1/contact': contactOk,
      });
      await t.tap(find.text('WhatsApp').first);
      await _settle(t);
      expect(launcher.opened.single.toString(), 'https://wa.me/919811100001');
    });

    testWidgets('WhatsApp is disabled with a reason when opted out', (t) async {
      final (e, launcher) = await open(t, {});
      expect(
        find.text('This vendor has stopped WhatsApp messages.'),
        findsOneWidget,
      );
      expect(
        find.text('No phone number saved for this vendor.'),
        findsOneWidget,
      );
      await t.ensureVisible(find.text('WhatsApp').at(1));
      await t.tap(find.text('WhatsApp').at(1), warnIfMissed: false);
      await _settle(t);
      expect(
        e.adapter.requests.where((r) => r.method == 'POST'),
        isEmpty,
        reason: 'a disabled button sends nothing',
      );
      expect(launcher.opened, isEmpty);
    });

    testWidgets('offline: asks for internet, dials nothing', (t) async {
      final (_, launcher) = await open(t, {
        'POST /analytics/vendor-finder/v1/contact': (o) => throw offline(o),
      });
      await t.tap(find.text('Call').first);
      await _settle(t);
      expect(
        find.text(
          'You need internet to call from here. Every call is recorded.',
        ),
        findsOneWidget,
      );
      expect(launcher.opened, isEmpty);
    });

    testWidgets('a refused contact shows the reason', (t) async {
      final (_, launcher) = await open(t, {
        'POST /analytics/vendor-finder/v1/contact': (o) =>
            jsonResponse(403, problem('VENDOR_BLACKLISTED', 403)),
      });
      await t.tap(find.text('Call').first);
      await _settle(t);
      expect(find.byType(SnackBar), findsOneWidget);
      expect(launcher.opened, isEmpty);
    });

    testWidgets('empty history says so', (t) async {
      t.view
        ..physicalSize = const Size(720, 1800)
        ..devicePixelRatio = 2;
      addTearDown(t.view.reset);
      final e = S5Env(
        routed({
          'GET /analytics/vendor-finder': (o) =>
              jsonResponse(200, finderJson([])),
        }),
        flavor: 'team',
      );
      await pumpApp(
        t,
        const VendorFinderScreen(
          initialRoute: PickOption(id: 'r1', label: 'Mumbai → Delhi'),
          initialVehicleType: PickOption(id: 'vt1', label: '32 ft MXL'),
        ),
        flavor: Flavor.team,
        overrides: s5Overrides(e),
      );
      await _settle(t);
      expect(find.text('No vendors with history'), findsOneWidget);
    });

    testWidgets('before a route is chosen it explains what to do', (t) async {
      final e = S5Env(routed({}), flavor: 'team');
      await pumpApp(
        t,
        const VendorFinderScreen(),
        flavor: Flavor.team,
        overrides: s5Overrides(e),
      );
      await _settle(t);
      expect(find.text('Choose a route and vehicle'), findsOneWidget);
      expect(e.adapter.requests, isEmpty);
    });
  });

  group('briefing card (ATOL-514)', () {
    Future<void> show(
      WidgetTester t,
      ResponseBody Function(RequestOptions) briefing, {
      String language = 'en',
    }) async {
      final e = S5Env(routed({'GET /ai/briefing': briefing}));
      await pumpApp(
        t,
        const Scaffold(body: SingleChildScrollView(child: BriefingCard())),
        flavor: Flavor.management,
        language: language,
        overrides: s5Overrides(e),
      );
      await _settle(t);
    }

    testWidgets('shows the headline and expands to every section', (t) async {
      await show(t, (o) => jsonResponse(200, briefingRowJson()));
      expect(find.text("Today's briefing"), findsOneWidget);
      expect(find.text('5 items need attention now'), findsOneWidget);
      expect(find.text('PL-1042 task overdue'), findsOneWidget);
      expect(find.text('18 open enquiries'), findsNothing);
      await t.tap(find.text('Read all'));
      await t.pump();
      expect(find.text('18 open enquiries'), findsOneWidget);
      expect(find.text('Show less'), findsOneWidget);
    });

    testWidgets('a plain list is labelled as such', (t) async {
      await show(t, (o) => jsonResponse(200, briefingRowJson(source: 'PLAIN')));
      expect(find.text("A plain list of today's figures."), findsOneWidget);
    });

    testWidgets('Hindi briefing and labels', (t) async {
      await show(
        t,
        (o) => jsonResponse(200, briefingRowJson(lang: 'hi')),
        language: 'hi',
      );
      expect(find.text('आज की ब्रीफिंग'), findsOneWidget);
      expect(find.text('5 मामले अभी ध्यान माँगते हैं'), findsOneWidget);
    });

    testWidgets('AI off: a calm note, not an error', (t) async {
      await show(t, (o) => jsonResponse(503, problem('AI_DISABLED', 503)));
      expect(
        find.text(
          'The briefing is not available right now. The figures below are still up to date.',
        ),
        findsOneWidget,
      );
      expect(find.text('Something went wrong'), findsNothing);
    });

    testWidgets('no permission: the card is not there at all', (t) async {
      await show(t, (o) => jsonResponse(403, problem('FORBIDDEN', 403)));
      expect(find.text("Today's briefing"), findsNothing);
    });

    testWidgets('not generated yet and cannot be built: calm note', (t) async {
      final e = S5Env(
        routed({
          'GET /ai/briefing': (o) => jsonResponse(200, null),
          'POST /ai/briefing': (o) => jsonResponse(200, null),
        }),
      );
      await pumpApp(
        t,
        const Scaffold(body: BriefingCard()),
        flavor: Flavor.management,
        overrides: s5Overrides(e),
      );
      await _settle(t);
      expect(find.text("Today's briefing is not ready yet."), findsOneWidget);
    });
  });

  group('translate toggle (ATOL-514)', () {
    Future<S5Env> pumpToggle(
      WidgetTester t,
      ResponseBody Function(RequestOptions) translate,
      String text,
    ) async {
      final e = S5Env(routed({'POST /ai/translate': translate}));
      await pumpApp(
        t,
        Scaffold(
          body: SingleChildScrollView(child: TranslatableText(text: text)),
        ),
        flavor: Flavor.management,
        overrides: s5Overrides(e),
      );
      return e;
    }

    testWidgets('Hindi text translates to English, original stays', (t) async {
      final e = await pumpToggle(
        t,
        (o) => jsonResponse(200, {
          'original': 'x',
          'translation': 'Please send the rate today.',
        }),
        'कृपया आज ही रेट भेजें।',
      );
      expect(find.text('Translate to English'), findsOneWidget);
      await t.tap(find.text('Translate to English'));
      await _settle(t);
      expect(e.adapter.requests.single.data, {
        'text': 'कृपया आज ही रेट भेजें।',
        'to': 'en',
      });
      expect(find.text('Please send the rate today.'), findsOneWidget);
      expect(find.text('कृपया आज ही रेट भेजें।'), findsOneWidget);
      // Toggle off and on again without a second request.
      await t.tap(find.text('Hide translation'));
      await t.pump();
      expect(find.text('Please send the rate today.'), findsNothing);
      await t.tap(find.text('Translate to English'));
      await t.pump();
      expect(find.text('Please send the rate today.'), findsOneWidget);
      expect(e.adapter.requests, hasLength(1));
    });

    testWidgets('English text translates to Hindi', (t) async {
      final e = await pumpToggle(
        t,
        (o) => jsonResponse(200, {'original': 'x', 'translation': 'रेट भेजें'}),
        'Please send rate',
      );
      await t.tap(find.text('Translate to Hindi'));
      await _settle(t);
      expect((e.adapter.requests.single.data as Map)['to'], 'hi');
      expect(find.text('रेट भेजें'), findsOneWidget);
    });

    testWidgets('AI off: message stays, a note and retry appear', (t) async {
      await pumpToggle(
        t,
        (o) => jsonResponse(503, problem('AI_DISABLED', 503)),
        'Please send rate',
      );
      await t.tap(find.text('Translate to Hindi'));
      await _settle(t);
      expect(find.text('Smart suggestions are switched off.'), findsOneWidget);
      expect(find.text('Please send rate'), findsOneWidget);
      expect(find.text('Try again'), findsOneWidget);
    });
  });

  group('email (ATOL-509)', () {
    testWidgets('card shows counts from the digest', (t) async {
      final e = S5Env(
        routed({'GET /email/digest': (o) => jsonResponse(200, digestJson())}),
      );
      await pumpApp(
        t,
        const Scaffold(body: EmailCard()),
        flavor: Flavor.management,
        overrides: s5Overrides(e),
      );
      await _settle(t);
      expect(find.text('7 emails waiting for a reply'), findsOneWidget);
      expect(find.text('Overdue: 3'), findsOneWidget);
      expect(find.text('Urgent: 1'), findsOneWidget);
    });

    for (final code in ['MAILBOX_NOT_CONNECTED', 'PROVIDER_UNAVAILABLE']) {
      testWidgets('card is calm when $code', (t) async {
        final e = S5Env(
          routed({
            'GET /email/digest': (o) => jsonResponse(
              code == 'PROVIDER_UNAVAILABLE' ? 503 : 422,
              problem(code, 422),
            ),
          }),
        );
        await pumpApp(
          t,
          const Scaffold(body: EmailCard()),
          flavor: Flavor.management,
          overrides: s5Overrides(e),
        );
        await _settle(t);
        expect(
          find.textContaining('Email is not switched on yet'),
          findsOneWidget,
        );
        expect(find.text('Something went wrong'), findsNothing);
      });
    }

    testWidgets('list: filter chip narrows the request', (t) async {
      t.view
        ..physicalSize = const Size(720, 1800)
        ..devicePixelRatio = 2;
      addTearDown(t.view.reset);
      final e = S5Env(
        routed({
          'GET /email/threads': (o) => jsonResponse(200, {
            'data': [threadRowJson('th-1', overdue: true, urgency: 'HIGH')],
            'meta': {'nextCursor': null, 'limit': 25},
          }),
        }),
      );
      await pumpApp(
        t,
        const EmailListScreen(),
        flavor: Flavor.management,
        overrides: s5Overrides(e),
      );
      await _settle(t);
      expect(find.text('Rate for Mumbai to Delhi'), findsOneWidget);
      expect(find.text('Overdue'), findsWidgets);
      await t.tap(find.widgetWithText(ChoiceChip, 'Overdue'));
      await _settle(t);
      expect(e.adapter.requests.last.queryParameters['overdue'], true);
    });

    testWidgets('list: empty state', (t) async {
      final empty = S5Env(
        routed({
          'GET /email/threads': (o) => jsonResponse(200, {
            'data': <Object>[],
            'meta': {'nextCursor': null, 'limit': 25},
          }),
        }),
      );
      await pumpApp(
        t,
        const EmailListScreen(),
        flavor: Flavor.management,
        overrides: s5Overrides(empty),
      );
      await _settle(t);
      expect(find.text('No emails waiting'), findsOneWidget);
    });

    testWidgets('list: mailbox not connected', (t) async {
      final off = S5Env(
        routed({
          'GET /email/threads': (o) =>
              jsonResponse(422, problem('MAILBOX_NOT_CONNECTED', 422)),
        }),
      );
      await pumpApp(
        t,
        const EmailListScreen(),
        flavor: Flavor.management,
        overrides: s5Overrides(off),
      );
      await _settle(t);
      expect(find.text('Email is not connected'), findsOneWidget);
    });

    Future<S5Env> openThread(
      WidgetTester t,
      ResponseBody Function(RequestOptions) summarise, {
      String? summary,
    }) async {
      t.view
        ..physicalSize = const Size(720, 2400)
        ..devicePixelRatio = 2;
      addTearDown(t.view.reset);
      final e = S5Env(
        routed({
          'GET /email/threads/th-1': (o) =>
              jsonResponse(200, threadDetailJson('th-1', summary: summary)),
          'POST /email/threads/th-1/summarise': summarise,
          'POST /ai/translate': (o) => jsonResponse(200, {
            'original': 'x',
            'translation': 'Please send the rate today.',
          }),
        }),
      );
      await pumpApp(
        t,
        const EmailThreadScreen(id: 'th-1'),
        flavor: Flavor.management,
        overrides: s5Overrides(e),
      );
      await _settle(t);
      return e;
    }

    testWidgets('thread: summary on demand, latest message translates', (
      t,
    ) async {
      final e = await openThread(
        t,
        (o) => jsonResponse(200, {'summary': 'Client wants a rate today.'}),
      );
      expect(find.text('Rate for Mumbai to Delhi'), findsOneWidget);
      expect(find.text('Kumar Roadlines'), findsOneWidget);
      expect(find.text('Overdue'), findsOneWidget);
      expect(find.text('Urgent'), findsOneWidget);
      expect(find.text('3 messages in this thread'), findsOneWidget);
      expect(
        find.text('No summary yet. Tap the button to get one.'),
        findsOneWidget,
      );

      await t.tap(find.text('Summarise this email'));
      await _settle(t);
      expect(find.text('Client wants a rate today.'), findsOneWidget);
      expect(find.text('Summarise again'), findsOneWidget);

      // The latest incoming message is Hindi: offer English.
      final toggle = find.text('Translate to English');
      await t.ensureVisible(toggle);
      await t.tap(toggle);
      await _settle(t);
      expect(find.text('Please send the rate today.'), findsOneWidget);
      expect(e.adapter.requests.any((r) => r.path == '/ai/translate'), isTrue);
    });

    testWidgets('thread: a saved summary shows without any AI call', (t) async {
      final e = await openThread(
        t,
        (o) => jsonResponse(503, problem('AI_DISABLED', 503)),
        summary: 'Saved summary text.',
      );
      expect(find.text('Saved summary text.'), findsOneWidget);
      expect(e.adapter.requests.where((r) => r.method == 'POST'), isEmpty);
    });

    testWidgets('thread: AI off leaves the thread readable', (t) async {
      await openThread(
        t,
        (o) => jsonResponse(503, problem('AI_DISABLED', 503)),
      );
      await t.tap(find.text('Summarise this email'));
      await _settle(t);
      expect(find.text('Smart suggestions are switched off.'), findsOneWidget);
      expect(find.text('Rate for Mumbai to Delhi'), findsOneWidget);
      expect(
        find.text('To reply or assign, use the web portal.'),
        findsOneWidget,
      );
    });
  });

  group('management overview (ATOL-509 / 514 / 519)', () {
    Future<S5Env> pumpHome(
      WidgetTester t, {
      required Map<String, ResponseBody Function(RequestOptions)> routes,
      String language = 'en',
      double scale = 1,
    }) async {
      t.view
        ..physicalSize = const Size(720, 5200)
        ..devicePixelRatio = 2;
      addTearDown(t.view.reset);
      final e = S5Env(routed(routes));
      await pumpApp(
        t,
        const ManagementHomeScreen(),
        flavor: Flavor.management,
        language: language,
        textScale: scale,
        overrides: [
          tokenStoreProvider.overrideWithValue(
            MemoryTokenStore()
              ..refresh = 'r'
              ..name = 'Ramesh Kumar',
          ),
          offlineProvider.overrideWith((ref) => Stream.value(false)),
          unsentEntriesProvider.overrideWith((ref) => Stream.value(const [])),
          ...s5Overrides(e),
        ],
      );
      await _settle(t);
      return e;
    }

    testWidgets('funnel summary and red items sit on one screen', (t) async {
      await pumpHome(
        t,
        routes: {
          'GET /dashboards/management-app': (o) =>
              jsonResponse(200, managementAppJson()),
          'GET /ai/briefing': (o) => jsonResponse(200, briefingRowJson()),
          'GET /email/digest': (o) => jsonResponse(200, digestJson()),
        },
      );
      // briefing first
      expect(find.text('5 items need attention now'), findsOneWidget);
      // red items
      expect(find.text('Needs attention now'), findsOneWidget);
      expect(find.text('Escalated to level 2'), findsOneWidget);
      expect(find.text('PL-1042'), findsOneWidget);
      expect(find.text('Rate not updated'), findsWidgets);
      // KPI tiles
      expect(find.text('1,250'), findsOneWidget);
      expect(find.text('37.5%'), findsOneWidget);
      expect(find.text('Below target'), findsOneWidget);
      expect(find.text('On target'), findsOneWidget);
      // funnels
      expect(find.text('Enquiries funnel'), findsOneWidget);
      expect(find.text('Placements funnel'), findsOneWidget);
      expect(find.text('Turned into business'), findsOneWidget);
      // email card
      expect(find.text('7 emails waiting for a reply'), findsOneWidget);
      expectNoTruncation(t);
      expectTouchTargets(t);
    });

    testWidgets('email and AI off do not blank the figures', (t) async {
      await pumpHome(
        t,
        routes: {
          'GET /dashboards/management-app': (o) =>
              jsonResponse(200, managementAppJson()),
          'GET /ai/briefing': (o) =>
              jsonResponse(503, problem('AI_DISABLED', 503)),
          'GET /email/digest': (o) =>
              jsonResponse(422, problem('MAILBOX_NOT_CONNECTED', 422)),
        },
      );
      expect(find.text('1,250'), findsOneWidget);
      expect(find.text('Escalated to level 2'), findsOneWidget);
      expect(find.textContaining('not available right now'), findsOneWidget);
      expect(
        find.textContaining('Email is not switched on yet'),
        findsOneWidget,
      );
    });

    testWidgets('no red items is a positive message', (t) async {
      await pumpHome(
        t,
        routes: {
          'GET /dashboards/management-app': (o) =>
              jsonResponse(200, managementAppJson(withRed: false)),
          'GET /ai/briefing': (o) => jsonResponse(200, briefingRowJson()),
          'GET /email/digest': (o) => jsonResponse(200, digestJson()),
        },
      );
      expect(find.text('Nothing is late. All good.'), findsOneWidget);
    });

    testWidgets('offline with a saved copy shows its time', (t) async {
      var off = false;
      final e = S5Env(
        routed({
          'GET /dashboards/management-app': (o) =>
              off ? throw offline(o) : jsonResponse(200, managementAppJson()),
          'GET /ai/briefing': (o) =>
              off ? throw offline(o) : jsonResponse(200, briefingRowJson()),
          'GET /email/digest': (o) =>
              off ? throw offline(o) : jsonResponse(200, digestJson()),
        }),
      );
      t.view
        ..physicalSize = const Size(720, 5200)
        ..devicePixelRatio = 2;
      addTearDown(t.view.reset);
      List<Override> ov() => [
        tokenStoreProvider.overrideWithValue(MemoryTokenStore()..refresh = 'r'),
        offlineProvider.overrideWith((ref) => Stream.value(false)),
        unsentEntriesProvider.overrideWith((ref) => Stream.value(const [])),
        ...s5Overrides(e),
      ];
      await pumpApp(
        t,
        const ManagementHomeScreen(),
        flavor: Flavor.management,
        overrides: ov(),
      );
      await _settle(t);
      expect(find.textContaining('Saved data. Last updated'), findsNothing);
      off = true;
      // New screen instance (as after reopening the app) reads the copy.
      await t.pumpWidget(const SizedBox());
      await pumpApp(
        t,
        const ManagementHomeScreen(),
        flavor: Flavor.management,
        overrides: ov(),
      );
      await _settle(t);
      expect(find.text('1,250'), findsOneWidget);
      expect(find.textContaining('Saved data. Last updated'), findsWidgets);
    });

    testWidgets('no permission shows the permission-denied state', (t) async {
      await pumpHome(
        t,
        routes: {
          'GET /dashboards/management-app': (o) =>
              jsonResponse(403, problem('FORBIDDEN', 403)),
          'GET /ai/briefing': (o) =>
              jsonResponse(403, problem('FORBIDDEN', 403)),
          'GET /email/digest': (o) =>
              jsonResponse(403, problem('FORBIDDEN', 403)),
        },
      );
      expect(find.text('You do not have access'), findsOneWidget);
    });
  });

  group('outbox (ATOL-532)', () {
    Future<_Outbox> openOutbox(WidgetTester t, List<OutboxEntry> items) async {
      t.view
        ..physicalSize = const Size(720, 2600)
        ..devicePixelRatio = 2;
      addTearDown(t.view.reset);
      final repo = _Outbox();
      when(() => repo.discard(any())).thenAnswer((_) async {});
      when(() => repo.retry(any())).thenAnswer((_) async {});
      when(() => repo.flush(any())).thenAnswer((_) async {});
      await pumpApp(
        t,
        const OutboxScreen(),
        overrides: [
          offlineProvider.overrideWith((ref) => Stream.value(false)),
          outboxRepositoryProvider.overrideWithValue(repo),
          unsentEntriesProvider.overrideWith((ref) => Stream.value(items)),
        ],
      );
      await _settle(t);
      return repo;
    }

    setUpAll(() {
      registerFallbackValue(S5Env(routed({})).dio);
    });

    testWidgets('waiting, refused and closed items each say what happened', (
      t,
    ) async {
      await openOutbox(t, [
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
      ]);
      expect(find.text('Not sent - will send when online'), findsOneWidget);
      expect(
        find.text(
          'There is no internet. It will be sent by itself, only once.',
        ),
        findsOneWidget,
      );
      expect(find.text('Could not send'), findsOneWidget);
      expect(find.text('Closed before it could be sent'), findsOneWidget);
      expect(find.text('Quote time is over.'), findsOneWidget);
      // A closed item cannot be retried; the refused one can.
      expect(find.text('Try again'), findsOneWidget);
      expect(find.text('Discard'), findsNWidgets(3));
      expectTouchTargets(t);
    });

    testWidgets('Send now flushes the queue once', (t) async {
      final repo = await openOutbox(t, [_entry('a', '/vendor/quotes')]);
      await t.tap(find.text('Send now'));
      await _settle(t);
      verify(() => repo.flush(any())).called(1);
    });

    testWidgets('Try again resets the entry and sends', (t) async {
      final repo = await openOutbox(t, [
        _entry(
          'b',
          '/fleet/own/v1/status',
          method: 'PUT',
          status: OutboxStatus.failed,
          error: 'HTTP_503',
        ),
      ]);
      await t.tap(find.text('Try again'));
      await _settle(t);
      verify(() => repo.retry('b')).called(1);
      verify(() => repo.flush(any())).called(1);
    });

    testWidgets('Discard asks first, then removes only that item', (t) async {
      final repo = await openOutbox(t, [_entry('a', '/vendor/quotes')]);
      await t.tap(find.text('Discard'));
      await _settle(t);
      expect(find.text('Discard this item?'), findsOneWidget);
      await t.tap(find.text('Cancel'));
      await _settle(t);
      verifyNever(() => repo.discard(any()));
      await t.tap(find.text('Discard'));
      await _settle(t);
      await t.tap(find.widgetWithText(FilledButton, 'Discard'));
      await _settle(t);
      verify(() => repo.discard('a')).called(1);
    });

    testWidgets('nothing waiting is a calm empty state', (t) async {
      await openOutbox(t, const []);
      expect(find.text('Everything is sent'), findsOneWidget);
      expect(find.text('Send now'), findsNothing);
    });

    testWidgets('status bar is red when something could not be sent', (
      t,
    ) async {
      var taps = 0;
      await pumpApp(
        t,
        Scaffold(
          body: Column(
            children: [
              OutboxStatusBarView(count: 2, failed: true, onTap: () => taps++),
            ],
          ),
        ),
      );
      expect(find.text('2 items waiting to send'), findsOneWidget);
      expect(find.byIcon(Icons.error), findsOneWidget);
      await t.tap(find.byType(OutboxStatusBarView));
      expect(taps, 1);
    });
  });

  group('voice notes (ATOL-531)', () {
    Future<(TextEditingController, FakeSpeech)> pumpField(
      WidgetTester t,
      FakeSpeech speech, {
      String initial = '',
      String language = 'en',
      int? maxLength,
    }) async {
      final c = TextEditingController(text: initial);
      addTearDown(c.dispose);
      final e = S5Env(routed({}));
      await pumpApp(
        t,
        Scaffold(
          body: Padding(
            padding: const EdgeInsets.all(16),
            child: VoiceNoteField(
              controller: c,
              labelText: 'Remarks',
              maxLength: maxLength,
            ),
          ),
        ),
        language: language,
        overrides: s5Overrides(e, speech: speech),
      );
      return (c, speech);
    }

    testWidgets('English dictation is added after the typed text', (t) async {
      final (c, speech) = await pumpField(
        t,
        FakeSpeech(phrase: 'ready by tomorrow'),
        initial: 'Tarpaulin available',
      );
      await t.tap(find.byTooltip('Say the note'));
      await _settle(t);
      expect(c.text, 'Tarpaulin available ready by tomorrow');
      expect(speech.localeUsed, 'en_IN');
      expect(find.text('Heard this. Please check the text.'), findsOneWidget);
      expectNoFieldOverlap(t);
    });

    testWidgets('Hindi uses hi_IN and Devanagari text', (t) async {
      final (c, speech) = await pumpField(
        t,
        FakeSpeech(phrase: 'कल सुबह तक तैयार'),
        language: 'hi',
      );
      await t.tap(find.byTooltip('बोलकर लिखें'));
      await _settle(t);
      expect(c.text, 'कल सुबह तक तैयार');
      expect(speech.localeUsed, 'hi_IN');
    });

    testWidgets('the person can edit what was heard', (t) async {
      final (c, _) = await pumpField(t, FakeSpeech(phrase: 'ready'));
      await t.tap(find.byTooltip('Say the note'));
      await _settle(t);
      await t.enterText(find.byType(TextFormField), 'ready tomorrow');
      expect(c.text, 'ready tomorrow');
    });

    testWidgets('dictation respects the maximum length', (t) async {
      final (c, _) = await pumpField(
        t,
        FakeSpeech(phrase: 'abcdefghij'),
        maxLength: 5,
      );
      await t.tap(find.byTooltip('Say the note'));
      await _settle(t);
      expect(c.text, 'abcde');
    });

    testWidgets('nothing heard keeps the text and says so', (t) async {
      final (c, _) = await pumpField(t, FakeSpeech(), initial: 'Keep me');
      await t.tap(find.byTooltip('Say the note'));
      await _settle(t);
      expect(c.text, 'Keep me');
      expect(
        find.text('Could not hear anything. Speak again or type.'),
        findsOneWidget,
      );
    });

    testWidgets('blocked microphone says to allow it in Settings', (t) async {
      await pumpField(t, FakeSpeech(available: false, permissionDenied: true));
      await t.tap(find.byTooltip('Say the note'));
      await _settle(t);
      expect(
        find.text(
          'Microphone is blocked. Allow it in Settings to speak the rate.',
        ),
        findsOneWidget,
      );
    });

    testWidgets('no voice on this phone: typing still works', (t) async {
      final (c, _) = await pumpField(t, FakeSpeech(available: false));
      await t.tap(find.byTooltip('Say the note'));
      await _settle(t);
      expect(
        find.text('Voice is not available on this phone. Please type.'),
        findsOneWidget,
      );
      await t.enterText(find.byType(TextFormField), 'typed');
      expect(c.text, 'typed');
    });
  });
}
