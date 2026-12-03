// Payloads shaped exactly like the NestJS presenters of Sprint 5:
// DashboardsService.get (kind management-app), BriefingService (AiBriefing
// row), EmailThreadsService.list/get, EmailReportService.digest,
// VendorFinderService.search/contact, AiFeaturesService.translate.
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/data/outbox_submitter.dart';
import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/db/outbox_repository.dart';
import 'package:atol_mobile/core/network/dio_client.dart';
import 'package:atol_mobile/core/storage/token_store.dart';
import 'package:dio/dio.dart';

import 'fake_api.dart';

/// Dio + in-memory database wired like the app, answering from `handler`.
class S5Env {
  S5Env(ApiHandler handler, {String flavor = 'management'}) {
    adapter = FakeAdapter(handler);
    dio = createApiDio(
      baseUrl: 'http://api.test',
      flavorKey: flavor,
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
}

/// A drop in the connection (no response at all).
DioException offline(RequestOptions o) =>
    DioException.connectionError(requestOptions: o, reason: 'airplane mode');

Map<String, dynamic> problem(String code, int status) => {
  'type': 'about:blank',
  'title': code,
  'status': status,
  'code': code,
  'detail': code,
  'requestId': 'r1',
};

Map<String, dynamic> _drill(String register, Map<String, Object> params) => {
  'register': register,
  'params': params,
};

/// `GET /dashboards/management-app` for an MD.
Map<String, dynamic> managementAppJson({
  bool withRed = true,
  bool withPlacements = true,
}) {
  final stages = [
    {
      'key': 'received',
      'count': 120,
      'parent': null,
      'pctOfParent': null,
      'pctOfTotal': 100.0,
    },
    {
      'key': 'goodRate',
      'count': 90,
      'parent': 'received',
      'pctOfParent': 75.0,
      'pctOfTotal': 75.0,
    },
    {
      'key': 'rateSentInTime',
      'count': 70,
      'parent': 'goodRate',
      'pctOfParent': 77.8,
      'pctOfTotal': 58.3,
    },
    {
      'key': 'rateNotUpdated',
      'count': 12,
      'parent': 'goodRate',
      'pctOfParent': 13.3,
      'pctOfTotal': 10.0,
    },
    {
      'key': 'converted',
      'count': 45,
      'parent': 'received',
      'pctOfParent': 37.5,
      'pctOfTotal': 37.5,
    },
  ];
  return {
    'kind': 'management-app',
    'generatedAt': '2026-12-04T03:30:00.000Z',
    'period': {'preset': 'month', 'from': '2026-12-01', 'to': '2026-12-04'},
    'scope': {'level': 'COMPANY', 'company': true, 'branches': 0},
    'tiles': [
      {
        'id': 'enquiries_received',
        'value': 120,
        'unit': 'count',
        'drill': _drill('enquiries', {'stage': 'received'}),
      },
      {
        'id': 'enquiry_conversion',
        'value': 37.5,
        'unit': 'pct',
        'status': 'RED',
        'target': {
          'targetPct': 40,
          'actualPct': 37.5,
          'status': 'RED',
          'gapPct': -2.5,
        },
        'drill': _drill('enquiries', {'stage': 'converted'}),
      },
      if (withPlacements)
        {
          'id': 'placement_success',
          'value': 82.5,
          'unit': 'pct',
          'status': 'GREEN',
          'target': {
            'targetPct': 80,
            'actualPct': 82.5,
            'status': 'GREEN',
            'gapPct': 2.5,
          },
          'drill': _drill('placements', {'from': '2026-12-01'}),
        },
      {
        'id': 'open_enquiries',
        'value': 18,
        'unit': 'count',
        'drill': _drill('enquiries', {'status': 'POSTED,QUOTING'}),
      },
      {
        'id': 'open_placements',
        'value': 1250,
        'unit': 'count',
        'drill': _drill('placements', {'status': 'POSTED'}),
      },
    ],
    'sections': {
      'enquiryFunnel': {
        'counts': {'received': 120},
        'stages': [
          for (final s in stages)
            {
              ...s,
              'drill': _drill('enquiries', {'stage': s['key']! as String}),
            },
        ],
        'rates': {
          'conversionPct': 37.5,
          'rateSentInTimePct': 77.8,
          'rateNotUpdatedPct': 13.3,
        },
        'targets': {
          'conversion': {
            'targetPct': 40,
            'actualPct': 37.5,
            'status': 'RED',
            'gapPct': -2.5,
          },
          'rateSentInTime': {
            'targetPct': null,
            'actualPct': 77.8,
            'status': 'NONE',
            'gapPct': null,
          },
        },
      },
      if (withPlacements)
        'placementFunnel': {
          'counts': {'requested': 40},
          'stages': [
            {
              'key': 'requested',
              'count': 40,
              'drill': _drill('placements', {}),
            },
            {'key': 'placed', 'count': 28, 'drill': _drill('placements', {})},
            {'key': 'partial', 'count': 3, 'drill': _drill('placements', {})},
            {
              'key': 'failed',
              'count': 4,
              'drill': _drill('failed-placements', {}),
            },
            {'key': 'open', 'count': 4, 'drill': _drill('placements', {})},
            {'key': 'cancelled', 'count': 1, 'drill': _drill('placements', {})},
          ],
          'success': {
            'unit': 'placements',
            'success': 28,
            'decided': 35,
            'ratePct': 80.0,
          },
          'target': {
            'targetPct': 80,
            'actualPct': 80,
            'status': 'GREEN',
            'gapPct': 0,
          },
        },
      'liveRequirements': {
        'enquiries': {'POSTED': 10, 'QUOTING': 8},
        'placements': {'POSTED': 1250},
      },
    },
    'redItems': [
      if (withRed) ...[
        {
          'id': 'escalations_l2',
          'count': 5,
          'oldestAt': '2026-12-03T04:00:00.000Z',
          'drill': {
            'path': '/tasks',
            'params': {'minEscalationLevel': 2},
          },
          'items': [
            {
              'id': 'task-1',
              'number': 'PL-1042',
              'branch': 'Mumbai',
              'owner': 'Anil Mehta',
              'since': '2026-12-03T04:00:00.000Z',
            },
            {
              'id': 'task-2',
              'number': 'EN-2081',
              'branch': 'Delhi',
              'owner': 'Sunita Rao',
              'since': '2026-12-03T06:30:00.000Z',
            },
          ],
        },
        {
          'id': 'rate_not_updated',
          'count': 12,
          'oldestAt': '2026-12-02T04:00:00.000Z',
          'drill': _drill('enquiries', {'status': 'RATE_NOT_UPDATED'}),
          'items': [
            {
              'id': 'enq-1',
              'number': 'EN-2070',
              'branch': 'Pune',
              'owner': null,
              'since': '2026-12-02T04:00:00.000Z',
            },
          ],
        },
      ],
    ],
    'notes': <String>[],
  };
}

/// `GET /ai/briefing`: the AiBriefing row.
Map<String, dynamic> briefingRowJson({
  String source = 'AI',
  String lang = 'en',
}) => {
  'id': 'b1',
  'userId': 'u1',
  'forDate': '2026-12-04T00:00:00.000Z',
  'language': lang,
  'source': source,
  'aiRequestId': null,
  'createdAt': '2026-12-04T02:30:00.000Z',
  'content': {
    'language': lang,
    'headline': lang == 'hi'
        ? '5 मामले अभी ध्यान माँगते हैं'
        : '5 items need attention now',
    'sections': [
      {
        'title': lang == 'hi' ? 'अभी' : 'Now',
        'bullets': [
          {
            'text': 'PL-1042 task overdue',
            'refs': ['PL-1042'],
          },
          {
            'text': 'Reply to Kumar Roadlines',
            'refs': ['EML-1'],
          },
        ],
      },
      {
        'title': lang == 'hi' ? 'काम' : 'Work',
        'bullets': [
          {'text': '18 open enquiries', 'refs': <String>[]},
        ],
      },
    ],
    'refMap': {
      'PL-1042': {'type': 'Task', 'id': 'task-1'},
      'EML-1': {'type': 'EmailThread', 'id': 'th-1'},
    },
    'facts': {'openEnquiries': 18},
  },
};

Map<String, dynamic> threadRowJson(
  String id, {
  String subject = 'Rate for Mumbai to Delhi',
  bool overdue = false,
  String urgency = 'NORMAL',
  String status = 'NEW',
  String? summary,
}) => {
  'id': id,
  'accountId': 'acc1',
  'subject': subject,
  'status': status,
  'urgency': urgency,
  'aiCategory': 'RATE_REQUEST',
  'categoryByUser': null,
  'labels': <String>[],
  'senderAddr': 'kumar@roadlines.example',
  'senderName': 'Kumar Roadlines',
  'summary': summary,
  'assignedToId': 'e1',
  'assignedTo': {'id': 'e1', 'name': 'Anil Mehta'},
  'clientId': null,
  'client': null,
  'slaDueAt': '2026-12-04T10:00:00.000Z',
  'overdue': overdue,
  'paused': false,
  'noReplyNeeded': false,
  'escalationLevel': 0,
  'lastMessageAt': '2026-12-04T03:00:00.000Z',
  'messageCount': 2,
};

Map<String, dynamic> threadDetailJson(String id, {String? summary}) => {
  ...threadRowJson(id, overdue: true, urgency: 'HIGH', summary: summary),
  'account': {'id': 'acc1', 'address': 'ops@atol.example', 'aiConsent': true},
  'emailMessages': [
    {
      'id': 'm1',
      'direction': 'IN',
      'fromAddr': 'kumar@roadlines.example',
      'bodyText': 'Please send rate for 32 ft MXL Mumbai to Delhi.',
      'isDraft': false,
      'occurredAt': '2026-12-03T05:00:00.000Z',
      'emailAttachments': <Object>[],
    },
    {
      'id': 'm2',
      'direction': 'OUT',
      'fromAddr': 'ops@atol.example',
      'bodyText': 'We will revert.',
      'isDraft': false,
      'occurredAt': '2026-12-03T06:00:00.000Z',
      'emailAttachments': <Object>[],
    },
    {
      'id': 'm3',
      'direction': 'IN',
      'fromAddr': 'kumar@roadlines.example',
      'bodyText': 'कृपया आज ही रेट भेजें।',
      'isDraft': false,
      'occurredAt': '2026-12-04T03:00:00.000Z',
      'emailAttachments': <Object>[],
    },
    {
      'id': 'm4',
      'direction': 'OUT',
      'fromAddr': 'ops@atol.example',
      'bodyText': 'draft text',
      'isDraft': true,
      'occurredAt': '2026-12-04T03:30:00.000Z',
      'emailAttachments': <Object>[],
    },
  ],
  'notes': <Object>[],
  'events': <Object>[],
  'viewers': <Object>[],
};

Map<String, dynamic> digestJson() => {
  'date': '2026-12-04',
  'overdue': 3,
  'dueToday': 2,
  'urgent': 1,
  'unanswered': 7,
  'items': [
    {
      'id': 'th-1',
      'subject': 'Rate for Mumbai to Delhi',
      'senderName': 'Kumar Roadlines',
      'senderAddr': 'kumar@roadlines.example',
      'overdue': true,
      'urgency': 'HIGH',
      'slaDueAt': '2026-12-04T04:00:00.000Z',
      'assignedTo': {'name': 'Anil Mehta'},
    },
  ],
};

/// One row of `GET /analytics/vendor-finder` (after the contact-number fix:
/// `phoneAvailable`, never `phone`).
Map<String, dynamic> finderRowJson(
  int rank,
  String firm, {
  bool rates = true,
  bool phone = true,
  bool wa = true,
  String? waReason,
  bool nearby = false,
  bool lowSample = false,
}) => {
  'rank': rank,
  'vendorId': 'v$rank',
  'firm': firm,
  'code': 'V$rank',
  'type': 'BROKER',
  'status': 'ACTIVE',
  'baseCity': 'Mumbai',
  'appUser': true,
  'score': 82.5,
  'trips': 14 - rank,
  'sampleSize': lowSample ? 2 : 9,
  'lowSample': lowSample,
  'lastTripAt': '2026-11-20T04:00:00.000Z',
  'quotes': 20,
  'wins': 9,
  'winRatePct': 45.0,
  'blacklisted': false,
  'nearby': nearby,
  'viaRoute': nearby ? {'id': 'r2', 'label': 'Mumbai - Surat'} : null,
  if (rates) ...{
    'lowestPaise': 7800000 + rank * 100000,
    'lowestAt': '2026-11-10T04:00:00.000Z',
    'averagePaise': 8200000 + rank * 100000,
    'lastPaise': 8000000 + rank * 100000,
  },
  'contact': {
    'phoneAvailable': phone,
    'whatsapp': {
      'available': wa,
      'reason': wa ? null : (waReason ?? 'NO_NUMBER'),
    },
  },
};

Map<String, dynamic> finderJson(List<Map<String, dynamic>> rows) => {
  'data': rows,
  'meta': {'page': 1, 'pageSize': 30, 'total': rows.length, 'totalPages': 1},
  'period': {'months': 3, 'fromMonth': '2026-10-01', 'toMonth': '2026-12-01'},
  'ratesVisible': rows.isNotEmpty && rows.first.containsKey('lowestPaise'),
  'contactVisible': true,
  'empty': rows.isEmpty,
  'fallback': null,
  'nearbyRoutes': <Object>[],
};

/// Answers by `"METHOD /path"`; anything else is a 404.
ApiHandler routed(Map<String, ResponseBody Function(RequestOptions)> routes) =>
    (o) {
      final h = routes['${o.method} ${o.path}'];
      return h == null ? jsonResponse(404, problem('NOT_FOUND', 404)) : h(o);
    };
