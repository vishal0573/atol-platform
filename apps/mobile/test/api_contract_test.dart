// JSON fixtures mirror API payloads; const literals add no value here.
// ignore_for_file: prefer_const_literals_to_create_immutables
// Contract tests: payloads shaped exactly like the NestJS API presents them
// (tasks.service present/get, presentVendorQuote, InboxService, notification
// views) and the request shapes the DTOs accept.
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/data/outbox_submitter.dart';
import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/db/outbox_repository.dart';
import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/network/dio_client.dart';
import 'package:atol_mobile/core/storage/token_store.dart';
import 'package:atol_mobile/features/notifications/data/notifications_repository.dart';
import 'package:atol_mobile/features/notifications/domain/app_notification.dart';
import 'package:atol_mobile/features/quotes/data/quotes_repository.dart';
import 'package:atol_mobile/features/quotes/domain/quote_models.dart';
import 'package:atol_mobile/features/tasks/data/tasks_repository.dart';
import 'package:atol_mobile/features/tasks/domain/task_models.dart';
import 'package:atol_mobile/features/whatsapp/data/wa_repository.dart';
import 'package:dio/dio.dart';
import 'package:drift/drift.dart' show driftRuntimeOptions;
import 'package:flutter_test/flutter_test.dart';

import 'helpers/fake_api.dart';

class _Env {
  _Env(ApiHandler handler) {
    adapter = FakeAdapter(handler);
    dio = createApiDio(
      baseUrl: 'http://api.test',
      flavorKey: 'team',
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
  }

  late final FakeAdapter adapter;
  late final Dio dio;
  late final AppDatabase db;
  late final OutboxRepository outbox;
  late final JsonCacheStore cache;
  late final OutboxSubmitter submitter;

  TasksRepository get tasks =>
      TasksRepository(dio: dio, cache: cache, submitter: submitter);
}

Map<String, dynamic> _taskRow(String id) => {
  'id': id,
  'type': 'QUOTE_COLLECTION',
  'enquiryId': 'e1',
  'placementId': null,
  'assigneeId': 'emp1',
  'backupId': null,
  'branchId': 'b1',
  'priority': 'HIGH',
  'status': 'OPEN',
  'ackDueAt': '2026-12-03T05:00:00.000Z',
  'dueAt': '2026-12-03T09:00:00.000Z',
  'acknowledgedAt': null,
  'escalationLevel': 1,
  'overdue': false,
  'pausedAt': null,
  'pausedTotalSec': 0,
  'timerVersion': 2,
  'branch': {'id': 'b1', 'name': 'Pune', 'zoneId': 'z1'},
  'assignee': {'id': 'emp1', 'name': 'Asha'},
  'backup': null,
  'acknowledgedBy': null,
  'requirement': {'kind': 'ENQUIRY', 'id': 'e1', 'number': 'ENQ-1001'},
  'remainingSec': 14400,
  'ackRemainingSec': 3600,
  'actions': {
    'acknowledge': true,
    'pause': false,
    'resume': false,
    'complete': false,
    'reassign': false,
    'escalate': true,
  },
};

void main() {
  driftRuntimeOptions.dontWarnAboutMultipleDatabases = true;

  group('tasks contract', () {
    test(
      'list reads every page (page, pageSize<=100) and parses the row',
      () async {
        final e = _Env((o) {
          final page = o.queryParameters['page'] as int;
          return jsonResponse(200, {
            'data': [_taskRow('t$page')],
            'meta': {
              'page': page,
              'pageSize': 100,
              'total': 2,
              'totalPages': 2,
            },
          });
        });
        final r = await e.tasks.list(team: false);
        expect(r.value.map((t) => t.id), ['t1', 't2']);
        expect(e.adapter.requests.map((q) => q.queryParameters['page']), [
          1,
          2,
        ]);
        final q = e.adapter.requests.first.queryParameters;
        expect(q['pageSize'], lessThanOrEqualTo(100));
        expect(q['mine'], true);
        expect(q['status'], 'OPEN,ACKNOWLEDGED,PAUSED');
        final t = r.value.first;
        expect(t.requirementNumber, 'ENQ-1001');
        expect(t.canAcknowledge, isTrue);
        expect(t.branchName, 'Pune');
        expect(t.assigneeName, 'Asha');
        expect(t.ackRemainingSec, 3600);
        expect(t.priority, 'HIGH');
      },
    );

    test('detail parses escalations and events as the API sends them', () {
      final t = AtolTaskFromApi.detail();
      expect(t.escalations.single.targetName, 'Meera');
      expect(t.escalations.single.reason, 'ACK_OVERDUE');
      expect(t.events.single.event, 'ACKNOWLEDGED');
      expect(t.events.single.actorName, 'Asha');
    });

    test('acknowledge sends an Idempotency-Key', () async {
      final e = _Env((o) => jsonResponse(200, _taskRow('t1')));
      final r = await e.tasks.acknowledge('t1');
      expect(r.sent, isTrue);
      final req = e.adapter.requests.single;
      expect(req.path, '/tasks/t1/acknowledge');
      expect(req.headers['Idempotency-Key'], isA<String>());
    });

    test(
      'ALREADY_ACKNOWLEDGED (409) counts as done, not a rejection',
      () async {
        final e = _Env(
          (o) => jsonResponse(409, {
            'status': 409,
            'code': 'ALREADY_ACKNOWLEDGED',
          }),
        );
        expect((await e.tasks.acknowledge('t1')).sent, isTrue);
        expect((await e.tasks.acknowledgeEscalation('t1', 2)).sent, isTrue);
        expect(await e.outbox.pending(), isEmpty);
      },
    );

    test(
      'ESCALATION_LIMIT_REACHED (429) is a rejection with its code',
      () async {
        final e = _Env(
          (o) => jsonResponse(429, {
            'status': 429,
            'code': 'ESCALATION_LIMIT_REACHED',
          }),
        );
        final r = await e.tasks.needHelp('t1', 'help');
        expect(r.rejected, isTrue);
        expect(r.code, 'ESCALATION_LIMIT_REACHED');
      },
    );

    test(
      'a plain throttle (429 RATE_LIMITED) stays queued for a retry',
      () async {
        final e = _Env(
          (o) => jsonResponse(429, {'status': 429, 'code': 'RATE_LIMITED'}),
        );
        final r = await e.tasks.needHelp('t1', 'help');
        expect(r.queued, isTrue);
      },
    );
  });

  group('quotes contract', () {
    test('my quotes: pages merge; vendor presenter row parses', () async {
      final e = _Env((o) {
        final page = o.queryParameters['page'] as int;
        return jsonResponse(200, {
          'data': [
            {
              'id': 'q$page',
              'placementId': 'p1',
              'enquiryId': null,
              'enquiryLineId': null,
              'vehicleTypeId': 'v1',
              'status': 'SUBMITTED',
              'ratePaise': 1500000,
              'rate2Paise': null,
              'totalPaise': 1500000,
              'qtyAvailable': 2,
              'availability': 'FROM_DATE',
              'availableAt': '2026-12-05T00:00:00.000Z',
              'validTill': null,
              'remarks': null,
              'source': 'APP',
              'isLate': false,
              'revisionNo': 2,
              'locked': false,
              'receivedAt': '2026-12-03T04:00:00.000Z',
              'updatedAt': '2026-12-03T04:00:00.000Z',
              'requirement': {
                'kind': 'PLACEMENT',
                'id': 'p1',
                'number': 'PL-2001',
                'status': 'POSTED',
                'quoteDeadlineAt': '2026-12-04T10:00:00.000Z',
              },
            },
          ],
          'meta': {'page': page, 'pageSize': 100, 'total': 2, 'totalPages': 2},
        });
      });
      final repo = QuotesRepository(
        dio: e.dio,
        cache: e.cache,
        submitter: e.submitter,
      );
      final r = await repo.myQuotes();
      expect(r.value.map((q) => q.id), ['q1', 'q2']);
      final q = r.value.first;
      expect(q.statusKey, 'revised');
      expect(q.availability.api, 'FROM_DATE');
      expect(q.requirement?.number, 'PL-2001');
      expect(q.requirement?.pathKind, 'placement');
    });

    test('submit and withdraw carry an Idempotency-Key', () async {
      final e = _Env((o) => jsonResponse(201, {'id': 'q1'}));
      final repo = QuotesRepository(
        dio: e.dio,
        cache: e.cache,
        submitter: e.submitter,
      );
      await repo.submit(
        kind: 'enquiry',
        id: 'e1',
        draft: const QuoteDraftFixture().draft,
        clientRequestId: 'c-1',
      );
      await repo.withdraw('q1');
      for (final r in e.adapter.requests) {
        expect(r.headers['Idempotency-Key'], isNotNull);
      }
      expect((e.adapter.requests.first.data as Map)['enquiryId'], 'e1');
      expect(e.adapter.requests.last.path, '/vendor/quotes/q1/withdraw');
    });
  });

  group('whatsapp contract', () {
    test('replies send the caller Idempotency-Key header', () async {
      final e = _Env((o) => jsonResponse(201, {'id': 'm1'}));
      final repo = WaRepository(e.dio);
      await repo.replyText('c1', 'hi', idempotencyKey: 'key-12345678');
      await repo.replyText('c1', 'hi', idempotencyKey: 'key-12345678');
      await repo.replyText('c1', 'yo');
      final keys = e.adapter.requests
          .map((r) => r.headers['Idempotency-Key'])
          .toList();
      expect(keys[0], 'key-12345678');
      expect(keys[1], 'key-12345678');
      // without one the client still adds a fresh key (the API requires it)
      expect(keys[2], isNotNull);
      expect(keys[2], isNot('key-12345678'));
    });

    test('templates: approved UTILITY only; the page row parses', () async {
      final e = _Env(
        (o) => jsonResponse(200, {
          'data': [
            {
              'id': 't1',
              'code': 'quote_request',
              'language': 'HI',
              'category': 'UTILITY',
              'body': 'नमस्ते {{name}}',
              'variables': ['name'],
              'providerStatus': 'APPROVED',
              'isActive': true,
              'sendable': true,
            },
            {
              'id': 't2',
              'code': 'old',
              'language': 'HI',
              'body': 'x',
              'variables': <String>[],
              'sendable': false,
            },
          ],
          'meta': {'page': 1, 'pageSize': 50, 'total': 2, 'totalPages': 1},
        }),
      );
      final list = await WaRepository(e.dio).approvedTemplates('HI');
      final req = e.adapter.requests.single;
      final q = req.queryParameters;
      expect(req.path, '/wa/templates/approved');
      expect(q['category'], 'UTILITY');
      expect(q['language'], 'HI');
      expect(list.map((t) => t.code), ['quote_request']);
    });

    test(
      'quick replies and conversation rows as the inbox sends them',
      () async {
        final e = _Env((o) {
          if (o.path == '/quick-replies') {
            return jsonResponse(200, {
              'data': [
                {
                  'id': 'r1',
                  'code': 'ok',
                  'language': 'HI',
                  'title': 'ठीक',
                  'body': 'ठीक है',
                  'channel': 'WHATSAPP',
                },
              ],
            });
          }
          return jsonResponse(200, {
            'data': [
              {
                'id': 'c1',
                'contactPhone': '919811100001',
                'status': 'ASSIGNED',
                'unreadCount': 1,
                'windowOpen': true,
                'windowRemainingSec': 3600,
                'replyOverdue': false,
                'vendor': {
                  'id': 'v1',
                  'firm': 'Sharma Logistics',
                  'type': 'FLEET_OWNER',
                  'language': 'HI',
                },
                'vendorContact': {'id': 'vc1', 'name': 'Sharma'},
                'unknownContact': false,
                'linkedEnquiry': {'id': 'e1', 'number': 'ENQ-1'},
                'linkedPlacement': null,
                'lastMessage': {
                  'body': 'rate?',
                  'type': 'TEXT',
                  'direction': 'IN',
                },
                'lastMessageAt': '2026-12-03T04:00:00.000Z',
              },
            ],
            'meta': {'nextCursor': null, 'limit': 50},
          });
        });
        final repo = WaRepository(e.dio);
        final qr = await repo.quickReplies('HI');
        expect(qr.single.body, 'ठीक है');
        expect(e.adapter.requests.first.queryParameters['language'], 'HI');
        final c = (await repo.conversations()).single;
        expect(c.firm, 'Sharma Logistics');
        expect(c.vendorLanguage, 'HI');
        expect(c.linkedNumber, 'ENQ-1');
        expect(c.lastMessageIncoming, isTrue);
        expect(e.adapter.requests.last.queryParameters['assignedTo'], 'me');
      },
    );

    test('WA_WINDOW_CLOSED problem+json maps to its code', () {
      final f = failureFromDio(
        DioException(
          requestOptions: RequestOptions(path: '/x'),
          response: Response(
            requestOptions: RequestOptions(path: '/x'),
            statusCode: 422,
            data: {
              'status': 422,
              'code': 'WA_WINDOW_CLOSED',
              'params': {'templateRequired': true},
            },
          ),
        ),
      );
      expect(f.code, 'WA_WINDOW_CLOSED');
      expect(f.params['templateRequired'], true);
    });
  });

  group('notifications contract', () {
    test('null params are dropped, not turned into the text "null"', () {
      final n = AppNotification.fromJson({
        'id': 'n1',
        'type': 'task.assigned',
        'titleKey': 'notif.task.assigned.title',
        'bodyKey': 'notif.task.assigned.body',
        'params': {'reqNo': null, 'level': 2},
        'severity': 'INFO',
        'entityType': 'Task',
        'entityId': 't1',
        'deepLink': '/tasks/t1',
        'requiresAck': false,
        'acknowledgedAt': null,
        'readAt': null,
        'createdAt': '2026-12-03T04:00:00.000Z',
      });
      expect(n.params, {'level': '2'});
    });

    test(
      'list sends limit; ack of an acked item is done; 204 replies',
      () async {
        final e = _Env((o) {
          if (o.path.endsWith('/ack')) {
            return jsonResponse(409, {
              'status': 409,
              'code': 'ALREADY_ACKNOWLEDGED',
            });
          }
          if (o.method == 'POST') return ResponseBody.fromString('', 204);
          return jsonResponse(200, {
            'data': <Object>[],
            'meta': {'nextCursor': null, 'limit': 50},
          });
        });
        final repo = NotificationsRepository(
          dio: e.dio,
          cache: e.cache,
          submitter: e.submitter,
        );
        await repo.list();
        expect(e.adapter.requests.single.queryParameters['limit'], 50);
        await repo.markRead('n1');
        await repo.markAllRead();
        expect((await repo.acknowledge('n1')).sent, isTrue);
      },
    );
  });
}

/// Fixtures kept out of the test bodies.
class QuoteDraftFixture {
  const QuoteDraftFixture();

  QuoteDraft get draft => const QuoteDraft(
    ratePaise: 100000,
    qty: 1,
    availability: QuoteAvailability.now,
  );
}

abstract final class AtolTaskFromApi {
  static AtolTask detail() => AtolTask.fromJson({
    ..._taskRow('t1'),
    'policy': {'clock': 'BRANCH'},
    'escalations': [
      {
        'id': 'x1',
        'taskId': 't1',
        'level': 1,
        'reason': 'ACK_OVERDUE',
        'targetEmployeeId': 'emp2',
        'notifiedIds': ['emp2'],
        'firedAt': '2026-12-03T06:00:00.000Z',
        'acknowledgedAt': null,
        'acknowledgedById': null,
        'targetEmployee': {'id': 'emp2', 'name': 'Meera'},
        'acknowledgedBy': null,
      },
    ],
    'events': [
      {
        'id': 'ev1',
        'taskId': 't1',
        'event': 'ACKNOWLEDGED',
        'actorId': 'emp1',
        'data': {'level': 1},
        'createdAt': '2026-12-03T05:30:00.000Z',
        'actorName': 'Asha',
      },
    ],
  });
}
