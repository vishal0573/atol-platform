// Data layer of the S4 features: spoken numbers, quotes (outbox, revision
// conflicts), tasks, WhatsApp and the notification inbox with deep links.
import 'dart:convert';

import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/data/outbox_submitter.dart';
import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/db/outbox_repository.dart';
import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/network/dio_client.dart';
import 'package:atol_mobile/core/storage/token_store.dart';
import 'package:atol_mobile/core/utils/inr_input.dart';
import 'package:atol_mobile/core/voice/spoken_number.dart';
import 'package:atol_mobile/features/notifications/domain/app_notification.dart';
import 'package:atol_mobile/features/notifications/domain/notification_router.dart';
import 'package:atol_mobile/features/quotes/data/quotes_repository.dart';
import 'package:atol_mobile/features/quotes/domain/quote_models.dart';
import 'package:atol_mobile/features/tasks/data/tasks_repository.dart';
import 'package:atol_mobile/features/tasks/domain/task_models.dart';
import 'package:atol_mobile/features/whatsapp/data/wa_repository.dart';
import 'package:atol_mobile/features/whatsapp/domain/wa_models.dart';
import 'package:atol_mobile/features/whatsapp/presentation/wa_conversations_screen.dart';
import 'package:dio/dio.dart';
import 'package:drift/drift.dart' show driftRuntimeOptions;
import 'package:flutter_test/flutter_test.dart';

import 'helpers/fake_api.dart';

class _Env {
  _Env(ApiHandler handler) {
    adapter = FakeAdapter(handler);
    dio = createApiDio(
      baseUrl: 'http://api.test',
      flavorKey: 'partner',
      appVersion: '0.1.0',
      tokenStore: MemoryTokenStore()
        ..access = 'a'
        ..refresh = 'r',
      languageCode: () => 'en',
      onSessionExpired: () {},
      adapter: adapter,
    );
    db = AppDatabase.memory();
    outbox = OutboxRepository(db);
    cache = JsonCacheStore(db);
    submitter = OutboxSubmitter(outbox: outbox, dio: dio);
    quotes = QuotesRepository(dio: dio, cache: cache, submitter: submitter);
  }

  late final FakeAdapter adapter;
  late final Dio dio;
  late final AppDatabase db;
  late final OutboxRepository outbox;
  late final JsonCacheStore cache;
  late final OutboxSubmitter submitter;
  late final QuotesRepository quotes;
}

ResponseBody _offline(RequestOptions o) =>
    throw DioException.connectionError(requestOptions: o, reason: 'off');

const _draft = QuoteDraft(
  ratePaise: 1500000,
  qty: 2,
  availability: QuoteAvailability.now,
  remarks: ' tarpaulin ',
);

void main() {
  driftRuntimeOptions.dontWarnAboutMultipleDatabases = true;

  group('spoken amounts', () {
    const <String, int>{
      'पंद्रह हज़ार': 15000,
      'पन्द्रह हजार': 15000,
      'fifteen thousand': 15000,
      'Fifteen Thousand rupees': 15000,
      'पंद्रह हज़ार पाँच सौ': 15500,
      'fifteen thousand five hundred': 15500,
      'एक लाख पच्चीस हज़ार': 125000,
      'one lakh twenty five thousand': 125000,
      'सवा लाख': 125000,
      'डेढ़ लाख': 150000,
      'डेढ़ हज़ार': 1500,
      'ढाई हज़ार': 2500,
      'साढ़े तीन हज़ार': 3500,
      '15000': 15000,
      '15,000': 15000,
      '1,25,000': 125000,
      '१५०००': 15000,
      '15 हज़ार': 15000,
      '1.5 lakh': 150000,
      'हज़ार': 1000,
      'पचासी हज़ार': 85000,
      'निन्यानवे हज़ार नौ सौ निन्यानवे': 99999,
      'twenty-five thousand': 25000,
      'two crore': 20000000,
      'दो सौ पचास': 250,
    }.forEach((said, rupees) {
      test('"$said" is $rupees', () => expect(parseSpokenRupees(said), rupees));
    });

    test('no number means null', () {
      expect(parseSpokenRupees(''), isNull);
      expect(parseSpokenRupees('hello there'), isNull);
      expect(parseSpokenRupees('शून्य'), isNull);
    });

    test('echo in words, English and Hindi', () {
      expect(
        rupeesInWords(125000, hindi: false),
        'one lakh twenty five thousand',
      );
      expect(
        rupeesInWords(15500, hindi: false),
        'fifteen thousand five hundred',
      );
      expect(rupeesInWords(15000, hindi: true), 'पंद्रह हज़ार');
      expect(rupeesInWords(85000, hindi: true), 'पचासी हज़ार');
      expect(rupeesInWords(0, hindi: true), '');
      // what is shown can be spoken back
      expect(parseSpokenRupees(rupeesInWords(98765, hindi: true)), 98765);
      expect(parseSpokenRupees(rupeesInWords(98765, hindi: false)), 98765);
    });

    test('Indian grouping while typing', () {
      expect(IndianGroupingFormatter.group('125000'), '1,25,000');
      expect(IndianGroupingFormatter.group('1234567'), '12,34,567');
      expect(IndianGroupingFormatter.group('999'), '999');
      expect(IndianGroupingFormatter.rupees('1,25,000'), 125000);
      expect(IndianGroupingFormatter.rupees(''), isNull);
      const f = IndianGroupingFormatter();
      final v = f.formatEditUpdate(
        TextEditingValue.empty,
        const TextEditingValue(text: '0125000x'),
      );
      expect(v.text, '1,25,000');
    });
  });

  group('quotes', () {
    test('submit offline is queued with a stable clientRequestId', () async {
      var online = false;
      final e = _Env((o) {
        if (!online) return _offline(o);
        return jsonResponse(201, {'id': 'q1'});
      });
      final id = e.quotes.newClientRequestId();
      final r = await e.quotes.submit(
        kind: 'placement',
        id: 'p1',
        draft: _draft,
        clientRequestId: id,
      );
      expect(r.queued, isTrue);
      final entry = (await e.outbox.pending()).single;
      expect(entry.path, '/vendor/quotes');
      final body = jsonDecode(entry.body!) as Map;
      expect(body['placementId'], 'p1');
      expect(body['ratePaise'], 1500000);
      expect(body['qtyAvailable'], 2);
      expect(body['availability'], 'NOW');
      expect(body['remarks'], 'tarpaulin');
      expect(body['clientRequestId'], id);

      // back online: the replay carries the same Idempotency-Key and body
      online = true;
      await e.outbox.flush(e.dio);
      final sent = e.adapter.requests.last;
      expect(sent.headers['Idempotency-Key'], entry.idempotencyKey);
      expect((sent.data as Map)['clientRequestId'], id);
      expect(await e.outbox.pending(), isEmpty);
    });

    test('enquiry line and later availability are sent', () async {
      final e = _Env((o) => jsonResponse(201, {}));
      await e.quotes.submit(
        kind: 'enquiry',
        id: 'e1',
        draft: QuoteDraft(
          ratePaise: 100,
          qty: 1,
          availability: QuoteAvailability.fromDate,
          availableAt: DateTime.utc(2026, 12, 6, 4),
          enquiryLineId: 'l2',
        ),
        clientRequestId: 'c',
      );
      final b = e.adapter.requests.single.data as Map;
      expect(b['enquiryId'], 'e1');
      expect(b['enquiryLineId'], 'l2');
      expect(b['availability'], 'FROM_DATE');
      expect(b['availableAt'], '2026-12-06T04:00:00.000Z');
    });

    test('edit sends revisionNo; VERSION_CONFLICT is a rejection', () async {
      final e = _Env(
        (o) => jsonResponse(409, {
          'type': 'about:blank',
          'title': 'Conflict',
          'status': 409,
          'code': 'VERSION_CONFLICT',
        }),
      );
      final r = await e.quotes.update(
        quoteId: 'q1',
        draft: _draft,
        revisionNo: 3,
      );
      expect(r.rejected, isTrue);
      expect(r.code, 'VERSION_CONFLICT');
      final req = e.adapter.requests.single;
      expect(req.method, 'PATCH');
      expect(req.path, '/vendor/quotes/q1');
      expect((req.data as Map)['revisionNo'], 3);
      // nothing stays queued, so the person can refresh and save again
      expect(await e.outbox.pending(), isEmpty);
      expect(await e.outbox.failed(), isEmpty);
    });

    test('QUOTE_DEADLINE_PASSED is a rejection with its code', () async {
      final e = _Env(
        (o) => jsonResponse(422, {
          'status': 422,
          'code': 'QUOTE_DEADLINE_PASSED',
        }),
      );
      final r = await e.quotes.submit(
        kind: 'placement',
        id: 'p1',
        draft: _draft,
        clientRequestId: 'c',
      );
      expect(r.code, 'QUOTE_DEADLINE_PASSED');
    });

    test('withdraw, decline and assisted entry', () async {
      final e = _Env((o) => jsonResponse(200, {}));
      await e.quotes.withdraw('q9', reason: 'sold');
      await e.quotes.decline(
        kind: 'placement',
        id: 'p1',
        clientRequestId: 'c1',
      );
      await e.quotes.assisted(
        kind: 'enquiry',
        id: 'e1',
        vendorId: 'v1',
        source: 'WA_REPLY',
        draft: _draft,
        clientRequestId: 'c2',
        note: 'said on call',
      );
      final r = e.adapter.requests;
      expect(r[0].path, '/vendor/quotes/q9/withdraw');
      expect((r[0].data as Map)['reason'], 'sold');
      expect(r[1].path, '/vendor/quotes/decline');
      expect((r[1].data as Map)['placementId'], 'p1');
      expect(r[2].path, '/quotes/assisted');
      final a = r[2].data as Map;
      expect(a['vendorId'], 'v1');
      expect(a['source'], 'WA_REPLY');
      expect(a['note'], 'said on call');
      expect(a['enquiryId'], 'e1');
    });

    test('context: own last rate only, open flag', () async {
      final e = _Env(
        (o) => jsonResponse(200, {
          'data': {
            'quotes': [
              {
                'id': 'q1',
                'status': 'SUBMITTED',
                'ratePaise': 8000000,
                'totalPaise': 8000000,
                'qtyAvailable': 1,
                'availability': 'NOW',
                'revisionNo': 2,
                'isLate': false,
                'locked': false,
              },
            ],
            'open': true,
            'quoteDeadlineAt': '2026-12-04T10:00:00.000Z',
            'lastRateHint': {
              'totalPaise': 7800000,
              'at': '2026-11-20T04:00:00.000Z',
            },
          },
        }),
      );
      final c = (await e.quotes.contextFor('placement', 'p1')).value;
      expect(c.open, isTrue);
      expect(c.lastRatePaise, 7800000);
      expect(c.liveFor(null)!.statusKey, 'revised');
      expect(c.byId('q1')!.ratePaise, 8000000);
    });

    test('my quotes: status keys and requirement', () {
      MyQuote q(String status, {int rev = 1}) => MyQuote.fromJson({
        'id': 'x',
        'status': status,
        'ratePaise': 100,
        'revisionNo': rev,
        'requirement': const {
          'kind': 'ENQUIRY',
          'id': 'e1',
          'number': 'EN-1',
          'quoteDeadlineAt': '2026-12-04T10:00:00.000Z',
        },
      });
      expect(q('SUBMITTED').statusKey, 'submitted');
      expect(q('SUBMITTED', rev: 2).statusKey, 'revised');
      expect(q('SELECTED').statusKey, 'selected');
      expect(q('NOT_SELECTED').statusKey, 'not_selected');
      expect(q('WITHDRAWN').statusKey, 'withdrawn');
      expect(q('DECLINED').statusKey, 'declined');
      expect(q('EXPIRED').statusKey, 'expired');
      expect(q('SUBMITTED').requirement!.pathKind, 'enquiry');
    });

    test('recipients: only listed vendors', () async {
      final e = _Env(
        (o) => jsonResponse(200, {
          'preview': false,
          'data': [
            {
              'kind': 'VENDOR',
              'vendorId': 'v1',
              'vendor': {
                'id': 'v1',
                'firm': 'Kumar Roadlines',
                'type': 'BROKER',
              },
            },
            {
              'kind': 'BRANCH',
              'branch': {'name': 'Mumbai'},
            },
          ],
        }),
      );
      final r = await e.quotes.recipients('placement', 'p1');
      expect(r.single.firm, 'Kumar Roadlines');
      expect(e.adapter.requests.single.path, '/placements/p1/recipients');
    });
  });

  group('tasks', () {
    final now = DateTime.utc(2026, 12, 3, 5);
    AtolTask task(Map<String, dynamic> j) => AtolTask.fromJson({
      'id': 't1',
      'type': 'BRANCH_ACK',
      'status': 'OPEN',
      ...j,
    }, now: now);

    test('countdown runs down from the fetch time', () {
      final t = task({'ackRemainingSec': 600, 'remainingSec': 7200});
      // open: the acknowledgement deadline counts
      expect(t.remainingAt(now), 600);
      expect(t.remainingAt(now.add(const Duration(minutes: 5))), 300);
      expect(t.isOverdueAt(now), isFalse);
      expect(t.isOverdueAt(now.add(const Duration(minutes: 11))), isTrue);
      final ack = task({'status': 'ACKNOWLEDGED', 'remainingSec': 7200});
      expect(ack.remainingAt(now), 7200);
    });

    test('overdue flag or a passed deadline marks it late', () {
      expect(
        task({'overdue': true, 'remainingSec': 100}).isOverdueAt(now),
        isTrue,
      );
      expect(task({'remainingSec': -30}).isOverdueAt(now), isTrue);
      expect(
        task({'status': 'COMPLETED', 'overdue': true}).isOverdueAt(now),
        isFalse,
      );
    });

    test('detail parses escalation steps and actions', () {
      final t = task({
        'actions': {'acknowledge': true, 'escalate': true},
        'escalationLevel': 1,
        'escalations': [
          {
            'level': 1,
            'reason': 'ACK_OVERDUE',
            'firedAt': '2026-12-03T04:00:00.000Z',
            'targetEmployee': {'id': 'e', 'name': 'Sunita Rao'},
          },
        ],
        'requirement': {'kind': 'PLACEMENT', 'id': 'p1', 'number': 'PL-1'},
      });
      expect(t.canAcknowledge, isTrue);
      expect(t.escalations.single.targetName, 'Sunita Rao');
      expect(t.escalations.single.acknowledged, isFalse);
      expect(t.requirementNumber, 'PL-1');
    });

    test(
      'list asks for mine or the team; acknowledge goes via the outbox',
      () async {
        var online = true;
        final e = _Env((o) {
          if (!online) return _offline(o);
          return jsonResponse(200, {
            'data': <Object>[],
            'meta': <String, Object>{},
          });
        });
        final repo = TasksRepository(
          dio: e.dio,
          cache: e.cache,
          submitter: e.submitter,
        );
        await repo.list(team: false);
        await repo.list(team: true);
        expect(e.adapter.requests[0].queryParameters['mine'], true);
        expect(e.adapter.requests[1].queryParameters['team'], true);
        online = false;
        final r = await repo.acknowledge('t7');
        expect(r.queued, isTrue);
        final entry = (await e.outbox.pending()).single;
        expect(entry.path, '/tasks/t7/acknowledge');
        expect(TasksRepository.taskIdOf(entry.path), 't7');
      },
    );

    test('need help sends the reason', () async {
      final e = _Env((o) => jsonResponse(200, {}));
      final repo = TasksRepository(
        dio: e.dio,
        cache: e.cache,
        submitter: e.submitter,
      );
      await repo.needHelp('t1', '  vendor not picking up ');
      final r = e.adapter.requests.single;
      expect(r.path, '/tasks/t1/escalate');
      expect((r.data as Map)['reason'], 'vendor not picking up');
    });

    test('ESCALATION_LIMIT_REACHED is a rejection', () async {
      final e = _Env(
        (o) => jsonResponse(429, {
          'status': 429,
          'code': 'ESCALATION_LIMIT_REACHED',
        }),
      );
      final repo = TasksRepository(
        dio: e.dio,
        cache: e.cache,
        submitter: e.submitter,
      );
      final r = await repo.needHelp('t1', 'help');
      // an hourly cap is a business rule: the person is told, nothing is replayed
      expect(r.rejected, isTrue);
      expect(r.code, 'ESCALATION_LIMIT_REACHED');
    });
  });

  group('whatsapp', () {
    test('conversation row', () {
      final c = WaConversation.fromJson(const {
        'id': 'c1',
        'contactPhone': '919811100001',
        'status': 'ASSIGNED',
        'unreadCount': 2,
        'windowOpen': false,
        'replyOverdue': true,
        'vendor': {'firm': 'Kumar Roadlines', 'language': 'HI'},
        'vendorContact': {'name': 'Ramesh'},
        'lastMessage': {'body': 'rate?', 'type': 'TEXT', 'direction': 'IN'},
        'linkedPlacement': {'number': 'PL-1'},
      });
      expect(c.firm, 'Kumar Roadlines');
      expect(c.status, 'assigned');
      expect(c.windowOpen, isFalse);
      expect(c.vendorLanguage, 'HI');
      expect(c.linkedNumber, 'PL-1');
    });

    test(
      'reply text and template bodies; window closed is its own code',
      () async {
        final e = _Env((o) {
          if ((o.data as Map).containsKey('text')) {
            return jsonResponse(422, {
              'status': 422,
              'code': 'WA_WINDOW_CLOSED',
              'params': {'templateRequired': true},
            });
          }
          return jsonResponse(201, {});
        });
        final repo = WaRepository(e.dio);
        Object? err;
        try {
          await repo.replyText('c1', ' hello ');
        } on Object catch (x) {
          err = x;
        }
        expect(failureFrom(err!).code, 'WA_WINDOW_CLOSED');
        expect((e.adapter.requests.first.data as Map)['text'], 'hello');
        await repo.replyTemplate(
          'c1',
          const TemplateChoice(
            WaTemplate(
              id: 't',
              code: 'quote_request',
              body: 'Hi {{name}}',
              variables: ['name'],
              language: 'HI',
            ),
            {'name': 'Ramesh'},
          ),
        );
        final b = e.adapter.requests.last.data as Map;
        expect(b['templateCode'], 'quote_request');
        expect(b['vars'], {'name': 'Ramesh'});
      },
    );

    test('template preview fills the values', () {
      const t = WaTemplate(
        id: 't',
        code: 'c',
        body: 'Hi {{name}}, rate for {{route}}?',
        variables: ['name', 'route'],
        language: 'EN',
      );
      expect(
        t.render({'name': 'Ramesh', 'route': 'Pune to Surat'}),
        'Hi Ramesh, rate for Pune to Surat?',
      );
      expect(t.render({'name': 'R'}), 'Hi R, rate for {{route}}?');
    });

    test('provider not connected is recognised', () async {
      final e = _Env(
        (o) => jsonResponse(503, {
          'status': 503,
          'code': 'PROVIDER_UNAVAILABLE',
        }),
      );
      Object? err;
      try {
        await WaRepository(e.dio).conversations();
      } on Object catch (x) {
        err = x;
      }
      expect(isWaNotConnected(failureFrom(err!)), isTrue);
    });

    test('messages page returns the cursor', () async {
      final e = _Env(
        (o) => jsonResponse(200, {
          'data': [
            {
              'id': 'm1',
              'direction': 'OUT',
              'type': 'TEXT',
              'body': 'ok',
              'status': 'READ',
              'timestamp': '2026-12-03T04:00:00.000Z',
            },
          ],
          'meta': {'nextCursor': 'abc', 'limit': 40},
        }),
      );
      final p = await WaRepository(e.dio).messages('c1');
      expect(p.items.single.incoming, isFalse);
      expect(p.items.single.status, 'read');
      expect(p.next, 'abc');
    });
  });

  group('notifications', () {
    AppNotification n(Map<String, dynamic> j) => AppNotification.fromJson({
      'id': 'n1',
      'type': 'task.assigned',
      'titleKey': 'notif.task.assigned.title',
      'severity': 'INFO',
      'createdAt': '2026-12-03T04:00:00.000Z',
      ...j,
    });

    test('push payloads open the right screen per flavor', () {
      String? p(Map<String, Object?> d, Flavor f) =>
          NotificationRouter.pathFor(d, f);
      expect(p({'type': 'task', 'id': 't1'}, Flavor.team), '/task/t1');
      expect(p({'type': 'task', 'id': 't1'}, Flavor.management), '/task/t1');
      expect(p({'type': 'task', 'id': 't1'}, Flavor.partner), isNull);
      expect(p({'type': 'task', 'id': '../x'}, Flavor.team), isNull);
      expect(p({'type': 'whatsapp', 'id': 'c1'}, Flavor.team), '/whatsapp/c1');
      expect(p({'type': 'quote', 'id': 'q1'}, Flavor.partner), '/quotes');
      expect(
        p({
          'type': 'requirement',
          'kind': 'enquiry',
          'id': 'e1',
        }, Flavor.partner),
        '/requirements/enquiry/e1',
      );
      expect(p({'type': 'nope', 'id': 'x'}, Flavor.team), isNull);
    });

    test('inbox rows lead to their screen', () {
      String? p(Map<String, dynamic> j, Flavor f) =>
          NotificationRouter.pathForInbox(n(j), f);
      expect(
        p({'entityType': 'Task', 'entityId': 't1'}, Flavor.team),
        '/task/t1',
      );
      expect(
        p({
          'type': 'wa.message_assigned',
          'entityType': 'WaConversation',
          'entityId': 'c1',
        }, Flavor.team),
        '/whatsapp/c1',
      );
      expect(
        p({
          'type': 'wa.message_assigned',
          'entityType': 'WaConversation',
          'entityId': 'c1',
        }, Flavor.management),
        isNull,
      );
      expect(
        p({
          'type': 'quote.selected',
          'entityType': 'Quote',
          'entityId': 'q',
        }, Flavor.partner),
        '/quotes',
      );
      expect(
        p({'type': 'summary.daily'}, Flavor.management),
        isNull,
      );
    });

    test('read and acknowledge state', () {
      final x = n({'requiresAck': true});
      expect(x.unread, isTrue);
      expect(x.needsAck, isTrue);
      final y = n({
        'requiresAck': true,
        'readAt': '2026-12-03T05:00:00.000Z',
        'acknowledgedAt': '2026-12-03T05:00:00.000Z',
      });
      expect(y.unread, isFalse);
      expect(y.needsAck, isFalse);
    });
  });
}
