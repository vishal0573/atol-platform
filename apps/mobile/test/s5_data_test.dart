// ignore_for_file: prefer_const_literals_to_create_immutables, document_ignores
// Unit and contract tests for the Sprint 5 mobile data layer: management
// dashboard, briefing, email, translate, vendor finder, contact links,
// outbox policy and the airplane-mode "exactly once" guarantee.
import 'dart:convert';

import 'package:atol_mobile/core/data/outbox_submitter.dart';
import 'package:atol_mobile/core/db/outbox_policy.dart';
import 'package:atol_mobile/core/db/outbox_repository.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/launch/contact_launcher.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/core/widgets/voice_note_field.dart';
import 'package:atol_mobile/features/ai/data/translate_repository.dart';
import 'package:atol_mobile/features/briefing/data/briefing_repository.dart';
import 'package:atol_mobile/features/briefing/domain/briefing.dart';
import 'package:atol_mobile/features/dashboard/data/dashboard_repository.dart';
import 'package:atol_mobile/features/dashboard/domain/management_dashboard.dart';
import 'package:atol_mobile/features/email/data/email_repository.dart';
import 'package:atol_mobile/features/email/domain/email_models.dart';
import 'package:atol_mobile/features/quotes/data/quotes_repository.dart';
import 'package:atol_mobile/features/quotes/domain/quote_models.dart';
import 'package:atol_mobile/features/vendor_finder/data/finder_repository.dart';
import 'package:atol_mobile/features/vendor_finder/domain/finder_models.dart';
import 'package:drift/drift.dart' show driftRuntimeOptions;
import 'package:flutter_test/flutter_test.dart';

import 'helpers/fake_api.dart';
import 'helpers/s5_fixtures.dart';

void main() {
  driftRuntimeOptions.dontWarnAboutMultipleDatabases = true;

  group('management dashboard (ATOL-519)', () {
    test('parses tiles, funnels and red items from the API payload', () {
      final d = ManagementDashboard.fromJson(managementAppJson());
      expect(d.tile('enquiries_received')!.value, 120);
      final conv = d.tile('enquiry_conversion')!;
      expect(conv.unit, 'pct');
      expect(conv.target!.missed, isTrue);
      expect(d.tile('placement_success')!.target!.met, isTrue);
      expect(d.enquiryFunnel!.received, 120);
      expect(d.enquiryFunnel!.conversionPct, 37.5);
      expect(d.placementFunnel!.requested, 40);
      expect(d.placementFunnel!.successPct, 80);
      expect(d.redItems.map((r) => r.id), [
        'escalations_l2',
        'rate_not_updated',
      ]);
      final esc = d.redItems.first;
      expect(esc.count, 5);
      expect(esc.opensTask, isTrue);
      expect(esc.items.first.id, 'task-1');
      expect(esc.items.first.since, DateTime.utc(2026, 12, 3, 4));
      expect(d.redItems.last.opensTask, isFalse);
      expect(d.periodFrom, DateTime.utc(2026, 12));
    });

    test('blocks the role may not see are simply absent', () {
      final d = ManagementDashboard.fromJson(
        managementAppJson(withRed: false, withPlacements: false),
      );
      expect(d.placementFunnel, isNull);
      expect(d.tile('placement_success'), isNull);
      expect(d.redItems, isEmpty);
    });

    test('a null figure stays null (never a made-up zero)', () {
      final d = ManagementDashboard.fromJson({
        'tiles': [
          {'id': 'enquiry_conversion', 'value': null, 'unit': 'pct'},
        ],
      });
      expect(d.tile('enquiry_conversion')!.value, isNull);
    });

    test(
      'repository calls the route and falls back to the saved copy',
      () async {
        var offlineNow = false;
        final e = S5Env((o) {
          if (offlineNow) throw offline(o);
          return jsonResponse(200, managementAppJson());
        });
        final repo = DashboardRepository(dio: e.dio, cache: e.cache);
        final fresh = await repo.managementApp();
        expect(fresh.fromCache, isFalse);
        expect(e.adapter.requests.single.path, '/dashboards/management-app');

        offlineNow = true;
        final saved = await repo.managementApp();
        expect(saved.fromCache, isTrue);
        expect(saved.updatedAt, isNotNull);
        expect(saved.value.tile('open_placements')!.value, 1250);
      },
    );

    test(
      'offline with nothing saved is an error the screen can show',
      () async {
        final e = S5Env((o) => throw offline(o));
        await expectLater(
          DashboardRepository(dio: e.dio, cache: e.cache).managementApp(),
          throwsA(isA<NetworkFailure>()),
        );
      },
    );

    test('permission denied is a ForbiddenFailure', () async {
      final e = S5Env((o) => jsonResponse(403, problem('FORBIDDEN', 403)));
      await expectLater(
        DashboardRepository(dio: e.dio, cache: e.cache).managementApp(),
        throwsA(isA<ForbiddenFailure>()),
      );
    });
  });

  group('briefing (ATOL-514)', () {
    test('parses the AiBriefing row and resolves references', () {
      final b = Briefing.fromJson(briefingRowJson());
      expect(b.fromAi, isTrue);
      expect(b.headline, '5 items need attention now');
      expect(b.sections, hasLength(2));
      final first = b.sections.first.bullets.first;
      final t = b.target(first)!;
      expect(t.type, 'Task');
      expect(t.id, 'task-1');
      expect(b.target(b.sections.last.bullets.single), isNull);
      expect(
        Briefing.fromJson(briefingRowJson(source: 'PLAIN')).fromAi,
        isFalse,
      );
    });

    test('Hindi briefing keeps its Devanagari text', () {
      final b = Briefing.fromJson(briefingRowJson(lang: 'hi'));
      expect(b.language, 'hi');
      expect(b.headline, contains('मामले'));
    });

    test('asks the server to build it when none exists yet', () async {
      final e = S5Env((o) {
        if (o.method == 'GET') return jsonResponse(200, null);
        return jsonResponse(200, briefingRowJson(source: 'PLAIN'));
      });
      final r = await BriefingRepository(dio: e.dio, cache: e.cache).today();
      expect(e.adapter.requests.map((q) => q.method), ['GET', 'POST']);
      expect(e.adapter.requests.last.path, '/ai/briefing');
      expect(r.value!.fromAi, isFalse);
    });

    test('uses the existing one without generating', () async {
      final e = S5Env((o) => jsonResponse(200, briefingRowJson()));
      final r = await BriefingRepository(dio: e.dio, cache: e.cache).today();
      expect(e.adapter.requests, hasLength(1));
      expect(r.value!.fromAi, isTrue);
    });

    test('offline shows the last saved briefing with its time', () async {
      var off = false;
      final e = S5Env((o) {
        if (off) throw offline(o);
        return jsonResponse(200, briefingRowJson());
      });
      final repo = BriefingRepository(dio: e.dio, cache: e.cache);
      await repo.today();
      off = true;
      final saved = await repo.today();
      expect(saved.fromCache, isTrue);
      expect(saved.value!.headline, isNotEmpty);
    });

    test('AI off is a typed failure the card can show calmly', () async {
      final e = S5Env((o) => jsonResponse(503, problem('AI_DISABLED', 503)));
      await expectLater(
        BriefingRepository(dio: e.dio, cache: e.cache).today(),
        throwsA(
          isA<ServerFailure>().having((f) => f.code, 'code', 'AI_DISABLED'),
        ),
      );
    });
  });

  group('email (ATOL-509)', () {
    test('digest parses counts and items', () async {
      final e = S5Env((o) => jsonResponse(200, digestJson()));
      final r = await EmailRepository(dio: e.dio, cache: e.cache).digest();
      expect(e.adapter.requests.single.path, '/email/digest');
      final d = r.value;
      expect((d.overdue, d.dueToday, d.urgent, d.unanswered), (3, 2, 1, 7));
      expect(d.items.single.urgent, isTrue);
      expect(d.items.single.ownerName, 'Anil Mehta');
    });

    test('unanswered list reads NEW and IN_PROGRESS, overdue first', () async {
      final e = S5Env((o) {
        final status = o.queryParameters['status'];
        return jsonResponse(200, {
          'data': status == 'NEW'
              ? [threadRowJson('a'), threadRowJson('shared')]
              : [
                  threadRowJson('b', overdue: true, status: 'IN_PROGRESS'),
                  threadRowJson('shared'),
                ],
          'meta': {'nextCursor': null, 'limit': 25},
        });
      });
      final rows = await EmailRepository(
        dio: e.dio,
        cache: e.cache,
      ).threads(overdue: true, urgent: true);
      expect(
        e.adapter.requests.map((q) => q.queryParameters['status']).toSet(),
        {'NEW', 'IN_PROGRESS'},
      );
      final q = e.adapter.requests.first.queryParameters;
      expect(q['overdue'], true);
      expect(q['urgent'], true);
      expect(rows.map((r) => r.id), ['b', 'a', 'shared']);
    });

    test('thread detail hides drafts, finds the last incoming', () async {
      final e = S5Env((o) => jsonResponse(200, threadDetailJson('th-1')));
      final d = await EmailRepository(
        dio: e.dio,
        cache: e.cache,
      ).thread('th-1');
      expect(d.messages.map((m) => m.id), ['m1', 'm2', 'm3']);
      expect(d.lastIncoming!.body, contains('रेट'));
      expect(d.row.overdue, isTrue);
      expect(d.row.urgent, isTrue);
    });

    test('summarise posts and returns the summary', () async {
      final e = S5Env(
        (o) => jsonResponse(200, {
          'summary': 'Client wants a rate today.',
          'requestId': 'x',
        }),
      );
      final s = await EmailRepository(
        dio: e.dio,
        cache: e.cache,
      ).summarise('th-1');
      expect(s, 'Client wants a rate today.');
      expect(e.adapter.requests.single.method, 'POST');
      expect(e.adapter.requests.single.path, '/email/threads/th-1/summarise');
    });

    test('mailbox not connected and provider down are typed codes', () async {
      for (final c in ['MAILBOX_NOT_CONNECTED', 'PROVIDER_UNAVAILABLE']) {
        final e = S5Env(
          (o) => jsonResponse(
            c == 'PROVIDER_UNAVAILABLE' ? 503 : 422,
            problem(c, 422),
          ),
        );
        await expectLater(
          EmailRepository(dio: e.dio, cache: e.cache).digest(),
          throwsA(isA<Failure>().having((f) => f.code, 'code', c)),
        );
      }
    });

    test('mergeOpenThreads drops duplicates, overdue first, then due', () {
      EmailThreadRow row(
        String id, {
        bool overdue = false,
        String due = '2026-12-04T10:00:00Z',
      }) => EmailThreadRow.fromJson({
        ...threadRowJson(id, overdue: overdue),
        'slaDueAt': due,
      });
      final out = mergeOpenThreads([
        row('late', due: '2026-12-05T10:00:00Z'),
        row('soon', due: '2026-12-04T08:00:00Z'),
        row('over', overdue: true, due: '2026-12-06T10:00:00Z'),
        row('soon', due: '2026-12-04T08:00:00Z'),
      ]);
      expect(out.map((r) => r.id), ['over', 'soon', 'late']);
    });
  });

  group('translate (ATOL-514)', () {
    test('posts text and target language, returns the translation', () async {
      final e = S5Env(
        (o) => jsonResponse(200, {
          'original': 'Please send rate',
          'translation': 'कृपया रेट भेजें',
          'detectedLanguage': 'en',
          'truncated': false,
          'requestId': 'r',
        }),
      );
      final t = await TranslateRepository(
        e.dio,
      ).translate('Please send rate', to: 'hi');
      expect(t, 'कृपया रेट भेजें');
      expect(e.adapter.requests.single.path, '/ai/translate');
      expect(e.adapter.requests.single.data, {
        'text': 'Please send rate',
        'to': 'hi',
      });
    });

    test('looksHindi picks the target language', () {
      expect(looksHindi('कृपया आज ही रेट भेजें'), isTrue);
      expect(looksHindi('Please send rate today'), isFalse);
      expect(looksHindi('PL-1042 रेट'), isTrue);
      expect(looksHindi('Rate 85000'), isFalse);
    });

    test('AI unavailable and unsupported language are typed', () async {
      for (final c in [
        'AI_DISABLED',
        'AI_BUDGET_EXHAUSTED',
        'LANGUAGE_NOT_SUPPORTED',
      ]) {
        final e = S5Env(
          (o) => jsonResponse(
            c == 'LANGUAGE_NOT_SUPPORTED' ? 422 : 503,
            problem(c, 503),
          ),
        );
        await expectLater(
          TranslateRepository(e.dio).translate('x', to: 'hi'),
          throwsA(isA<Failure>().having((f) => f.code, 'code', c)),
        );
      }
    });
  });

  group('vendor finder (ATOL-523)', () {
    test('parses ranked vendors; no phone number is in the list', () async {
      final e = S5Env(
        (o) => jsonResponse(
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
        flavor: 'team',
      );
      final r = await FinderRepository(
        e.dio,
      ).search(routeId: 'r1', vehicleTypeId: 'vt1');
      final q = e.adapter.requests.single.queryParameters;
      expect(e.adapter.requests.single.path, '/analytics/vendor-finder');
      expect(q['routeId'], 'r1');
      expect(q['vehicleTypeId'], 'vt1');
      expect(q['months'], 3);
      expect(q['rank'], 'lowest');
      expect(q['pageSize'], lessThanOrEqualTo(100));
      expect(r.ratesVisible, isTrue);
      expect(r.contactVisible, isTrue);
      final v = r.vendors;
      expect(v.map((x) => x.firm), [
        'Kumar Roadlines',
        'Shree Transport',
        'No Phone Carriers',
      ]);
      expect(v[0].lowestPaise, 7900000);
      expect(v[0].phoneAvailable, isTrue);
      expect(v[0].whatsappAvailable, isTrue);
      expect(v[1].whatsappReason, WaReason.optedOut);
      expect(v[1].nearby, isTrue);
      expect(v[1].viaRoute, 'Mumbai - Surat');
      expect(v[1].lowSample, isTrue);
      expect(v[2].phoneAvailable, isFalse);
    });

    test('without rate permission the search is repeated by score', () async {
      final e = S5Env((o) {
        if (o.queryParameters['rank'] == 'lowest') {
          return jsonResponse(403, problem('FIELD_NOT_ALLOWED', 403));
        }
        return jsonResponse(
          200,
          finderJson([finderRowJson(1, 'Kumar Roadlines', rates: false)]),
        );
      }, flavor: 'team');
      final r = await FinderRepository(
        e.dio,
      ).search(routeId: 'r1', vehicleTypeId: 'vt1');
      expect(e.adapter.requests.map((q) => q.queryParameters['rank']), [
        'lowest',
        'score',
      ]);
      expect(r.ratesVisible, isFalse);
      expect(r.vendors.single.hasRates, isFalse);
    });

    test('empty history is an empty list; offline is a failure', () async {
      final empty = S5Env(
        (o) => jsonResponse(200, finderJson([])),
        flavor: 'team',
      );
      expect(
        (await FinderRepository(
          empty.dio,
        ).search(routeId: 'r', vehicleTypeId: 'v')).vendors,
        isEmpty,
      );
      final off = S5Env((o) => throw offline(o), flavor: 'team');
      await expectLater(
        FinderRepository(off.dio).search(routeId: 'r', vehicleTypeId: 'v'),
        throwsA(isA<NetworkFailure>()),
      );
    });

    test('reveal posts the channel and ids, returns the number', () async {
      final e = S5Env((o) {
        final channel = (o.data as Map)['channel'];
        return jsonResponse(200, {
          'vendorId': 'v1',
          'channel': channel,
          'phone': channel == 'CALL' ? '9811100001' : null,
          'whatsapp': channel == 'WHATSAPP' ? '919811100001' : null,
          'blacklisted': false,
        });
      }, flavor: 'team');
      final repo = FinderRepository(e.dio);
      final call = await repo.reveal(
        'v1',
        ContactChannel.call,
        routeId: 'r1',
        vehicleTypeId: 'vt1',
      );
      final wa = await repo.reveal('v1', ContactChannel.whatsapp);
      expect(e.adapter.requests.first.method, 'POST');
      expect(
        e.adapter.requests.first.path,
        '/analytics/vendor-finder/v1/contact',
      );
      expect(e.adapter.requests.first.data, {
        'channel': 'CALL',
        'routeId': 'r1',
        'vehicleTypeId': 'vt1',
      });
      expect(e.adapter.requests.last.data, {'channel': 'WHATSAPP'});
      expect(call.phone, '9811100001');
      expect(wa.whatsapp, '919811100001');
    });

    test('blacklisted vendor and missing consent are typed', () async {
      for (final c in ['VENDOR_BLACKLISTED', 'WA_NO_CONSENT']) {
        final e = S5Env(
          (o) => jsonResponse(
            c == 'WA_NO_CONSENT' ? 422 : 403,
            problem(c, 422),
          ),
          flavor: 'team',
        );
        await expectLater(
          FinderRepository(e.dio).reveal('v1', ContactChannel.whatsapp),
          throwsA(isA<Failure>().having((f) => f.code, 'code', c)),
        );
      }
    });

    test('route picker reads /lookups/routes', () async {
      final e = S5Env(
        (o) => jsonResponse(200, {
          'data': [
            {
              'id': 'r1',
              'code': null,
              'name': 'Mumbai → Delhi',
              'nameHi': null,
            },
          ],
          'meta': {'page': 1, 'pageSize': 30, 'total': 1, 'totalPages': 1},
        }),
        flavor: 'team',
      );
      final o = await FinderRepository(e.dio).searchRoutes('mum');
      expect(e.adapter.requests.single.path, '/lookups/routes');
      expect(e.adapter.requests.single.queryParameters['q'], 'mum');
      expect(o.single.label, 'Mumbai → Delhi');
    });
  });

  group('contact links', () {
    test('Indian numbers in any spelling become tel and wa.me links', () {
      for (final raw in [
        '9811100001',
        '98111 00001',
        '+91 98111 00001',
        '09811100001',
        '919811100001',
      ]) {
        expect(telUri(raw).toString(), 'tel:+919811100001', reason: raw);
        expect(
          whatsappUri(raw).toString(),
          'https://wa.me/919811100001',
          reason: raw,
        );
      }
    });

    test('foreign numbers need their plus; junk is rejected', () {
      expect(dialDigits('+44 20 7946 0958'), '442079460958');
      expect(dialDigits('12345'), isNull);
      expect(dialDigits(''), isNull);
      expect(dialDigits(null), isNull);
      expect(telUri('call me'), isNull);
    });
  });

  group('formatting', () {
    test('compact rupees use lakh and crore (EN) and लाख, करोड़ (HI)', () {
      expect(Inr.compactPaise(8500000, hindi: false), '₹85,000');
      expect(Inr.compactPaise(125000000, hindi: false), '₹12.5 lakh');
      expect(Inr.compactPaise(125000000, hindi: true), '₹12.5 लाख');
      expect(Inr.compactPaise(1000000000, hindi: true), '₹1 करोड़');
      expect(Inr.compactPaise(1230000000, hindi: false), '₹1.2 crore');
    });

    test('counts use Indian grouping', () {
      expect(Inr.count(125000), '1,25,000');
      expect(Inr.count(1250), '1,250');
    });
  });

  group('voice notes (ATOL-531)', () {
    test('dictation is added after what is already typed', () {
      expect(
        joinDictation('Tarpaulin available', 'ready tomorrow'),
        'Tarpaulin available ready tomorrow',
      );
      expect(joinDictation('', ' ready '), 'ready');
      expect(joinDictation('abc', '  '), 'abc');
      expect(joinDictation('तिरपाल है ', 'कल तक'), 'तिरपाल है कल तक');
    });
  });

  group('outbox policy (ATOL-532)', () {
    test('kinds are recognised from method and path', () {
      expect(outboxKindOf('POST', '/vendor/quotes'), OutboxKind.quote);
      expect(outboxKindOf('POST', '/quotes/assisted'), OutboxKind.quote);
      expect(
        outboxKindOf('PATCH', '/vendor/quotes/q1'),
        OutboxKind.quoteChange,
      );
      expect(
        outboxKindOf('POST', '/vendor/quotes/q1/withdraw'),
        OutboxKind.quoteWithdraw,
      );
      expect(outboxKindOf('POST', '/tasks/t1/acknowledge'), OutboxKind.taskAck);
      expect(
        outboxKindOf('PUT', '/fleet/own/v1/status'),
        OutboxKind.fleetStatus,
      );
      expect(
        outboxKindOf('POST', '/wa/conversations/c1/messages'),
        OutboxKind.waReply,
      );
      expect(outboxKindOf('PATCH', '/me'), OutboxKind.language);
      expect(outboxKindOf('GET', '/x'), OutboxKind.other);
    });

    test('conflicts are the changed-situation rejections only', () {
      for (final c in [
        'QUOTE_DEADLINE_PASSED',
        'REQUIREMENT_CLOSED',
        'VERSION_CONFLICT',
      ]) {
        expect(isConflictCode(c), isTrue, reason: c);
      }
      for (final c in [
        'FORBIDDEN',
        'VENDOR_BLACKLISTED',
        'HTTP_503',
        'NETWORK',
        null,
      ]) {
        expect(isConflictCode(c), isFalse, reason: '$c');
      }
    });

    test('already acknowledged counts as done, other 409s do not', () {
      expect(
        isAlreadyDone('/tasks/t1/acknowledge', 'ALREADY_ACKNOWLEDGED'),
        isTrue,
      );
      expect(
        isAlreadyDone('/tasks/t1/escalate', 'ALREADY_ACKNOWLEDGED'),
        isFalse,
      );
      expect(
        isAlreadyDone('/tasks/t1/acknowledge', 'VERSION_CONFLICT'),
        isFalse,
      );
    });
  });

  group('offline outbox end to end (ATOL-532)', () {
    QuoteDraft draft() => const QuoteDraft(
      ratePaise: 8500000,
      qty: 2,
      availability: QuoteAvailability.now,
    );

    test('an airplane-mode quote is sent once on reconnect', () async {
      var online = false;
      final created = <String>{}; // server side: creations by key
      final e = S5Env((o) {
        if (!online) throw offline(o);
        created.add(o.headers['Idempotency-Key']! as String);
        return jsonResponse(201, {'id': 'q1'});
      }, flavor: 'partner');
      final repo = QuotesRepository(
        dio: e.dio,
        cache: e.cache,
        submitter: e.submitter,
      );

      final r = await repo.submit(
        kind: 'placement',
        id: 'p1',
        draft: draft(),
        clientRequestId: 'c-1',
      );
      expect(r.queued, isTrue, reason: 'offline: stored, not pretended sent');
      expect(await e.outbox.pending(), hasLength(1));
      expect((await e.outbox.pending()).single.lastError, 'NETWORK');

      // Still offline: a retry on resume changes nothing.
      await e.outbox.flush(e.dio);
      expect(await e.outbox.pending(), hasLength(1));
      final offlineAttempts = e.adapter.requests.length;

      online = true;
      // Reconnect, app resume and the Send now button fire together.
      await Future.wait([
        e.outbox.flush(e.dio),
        e.outbox.flush(e.dio),
        e.outbox.flush(e.dio),
      ]);
      await e.outbox.flush(e.dio);
      expect(await e.outbox.pending(), isEmpty);
      expect(await e.outbox.failed(), isEmpty);
      expect(
        e.adapter.requests.length - offlineAttempts,
        1,
        reason: 'exactly one request got through',
      );
      expect(created, hasLength(1));
    });

    test('a lost answer is replayed with the same key', () async {
      var dropAnswer = true;
      final effective = <String, int>{};
      final e = S5Env((o) {
        final key = o.headers['Idempotency-Key']! as String;
        // The server does the work once per key, replays afterwards.
        effective[key] = 1;
        if (dropAnswer) {
          dropAnswer = false;
          throw offline(o); // the answer never reached the phone
        }
        return jsonResponse(200, {'id': 'q1', 'replayed': true});
      }, flavor: 'partner');
      final repo = QuotesRepository(
        dio: e.dio,
        cache: e.cache,
        submitter: e.submitter,
      );
      final r = await repo.submit(
        kind: 'placement',
        id: 'p1',
        draft: draft(),
        clientRequestId: 'c-1',
      );
      expect(r.queued, isTrue);
      await e.outbox.flush(e.dio);
      expect(await e.outbox.pending(), isEmpty);
      final keys = e.adapter.requests
          .map((q) => q.headers['Idempotency-Key'])
          .toSet();
      expect(keys, hasLength(1));
      expect(e.adapter.requests, hasLength(2));
      expect(effective.values.single, 1);
    });

    test('a quote closed while offline becomes a kept conflict', () async {
      var online = false;
      final e = S5Env((o) {
        if (!online) throw offline(o);
        return jsonResponse(422, problem('QUOTE_DEADLINE_PASSED', 422));
      }, flavor: 'partner');
      final repo = QuotesRepository(
        dio: e.dio,
        cache: e.cache,
        submitter: e.submitter,
      );
      await repo.submit(
        kind: 'placement',
        id: 'p1',
        draft: draft(),
        clientRequestId: 'c-1',
      );
      online = true;
      await e.outbox.flush(e.dio);
      final failed = await e.outbox.failed();
      expect(failed.single.lastError, 'QUOTE_DEADLINE_PASSED');
      expect(isConflictCode(failed.single.lastError), isTrue);
      final before = e.adapter.requests.length;
      await e.outbox.flush(e.dio); // no automatic retry of a conflict
      expect(e.adapter.requests.length, before);
      expect(await e.outbox.pending(), isEmpty);
    });

    test('acknowledged elsewhere counts as sent in the flush', () async {
      final e = S5Env(
        (o) => jsonResponse(409, problem('ALREADY_ACKNOWLEDGED', 409)),
        flavor: 'team',
      );
      await e.outbox.enqueue(method: 'POST', path: '/tasks/t1/acknowledge');
      await e.outbox.flush(e.dio);
      expect(await e.outbox.pending(), isEmpty);
      expect(await e.outbox.failed(), isEmpty);
    });

    test('an entry queued during a flush is sent by the same flush', () async {
      final e = S5Env((o) => jsonResponse(200, {'ok': true}), flavor: 'team');
      await e.outbox.enqueue(method: 'POST', path: '/a');
      final first = e.outbox.flush(e.dio);
      await e.outbox.enqueue(method: 'POST', path: '/b');
      await e.outbox.flush(e.dio); // asked while running
      await first;
      expect(await e.outbox.pending(), isEmpty);
      expect(
        e.adapter.requests.map((q) => q.path),
        containsAll(['/a', '/b']),
      );
    });

    test('a failing entry is not hammered within one flush', () async {
      final e = S5Env(
        (o) => jsonResponse(503, problem('INTERNAL_ERROR', 503)),
        flavor: 'team',
      );
      await e.outbox.enqueue(method: 'POST', path: '/a');
      final first = e.outbox.flush(e.dio);
      await e.outbox.flush(e.dio);
      await first;
      expect(e.adapter.requests, hasLength(1));
      expect((await e.outbox.pending()).single.attempts, 1);
    });

    test('sent entries older than a week are purged, recent kept', () async {
      var now = DateTime.utc(2026, 12, 4);
      final e = S5Env((o) => jsonResponse(200, {}), flavor: 'team');
      final repo = OutboxRepository(e.db, clock: () => now);
      final old = await repo.enqueue(method: 'POST', path: '/old');
      await repo.markSent(old.id);
      now = DateTime.utc(2026, 12, 10);
      final recent = await repo.enqueue(method: 'POST', path: '/recent');
      await repo.markSent(recent.id);
      now = DateTime.utc(2026, 12, 12);
      expect(await repo.purgeSent(), 1);
      expect(await repo.byId(old.id), isNull);
      expect(await repo.byId(recent.id), isNotNull);
    });

    test('the submitter result helpers still describe the queue', () {
      expect(const SubmitResult(SubmitStatus.queued).queued, isTrue);
      expect(jsonEncode({'ok': true}), isNotEmpty);
    });
  });
}
