// Screenshot (golden) tests for the S4 screens: partner quote (empty, filled,
// validation error, not sent), my quotes, edit quote, team assisted entry,
// tasks (with overdue), task detail, WhatsApp list / thread / template
// picker, notification inbox. EN and HI at 100% and 130% text.
// Each case also asserts: no overflow, no truncated text, 48dp touch targets.
//
// Regenerate: flutter test --update-goldens test/golden_s4_test.dart
import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/storage/token_store.dart';
import 'package:atol_mobile/features/notifications/data/notifications_providers.dart';
import 'package:atol_mobile/features/notifications/domain/app_notification.dart';
import 'package:atol_mobile/features/notifications/presentation/notifications_screen.dart';
import 'package:atol_mobile/features/quotes/data/quotes_providers.dart';
import 'package:atol_mobile/features/quotes/domain/quote_models.dart';
import 'package:atol_mobile/features/quotes/presentation/assisted_quote_screen.dart';
import 'package:atol_mobile/features/quotes/presentation/my_quotes_screen.dart';
import 'package:atol_mobile/features/quotes/presentation/quote_screen.dart';
import 'package:atol_mobile/features/requirements/data/requirements_providers.dart';
import 'package:atol_mobile/features/requirements/domain/vendor_requirement.dart';
import 'package:atol_mobile/features/tasks/data/tasks_providers.dart';
import 'package:atol_mobile/features/tasks/domain/task_models.dart';
import 'package:atol_mobile/features/tasks/presentation/task_detail_screen.dart';
import 'package:atol_mobile/features/tasks/presentation/tasks_screen.dart';
import 'package:atol_mobile/features/team_requirements/domain/team_requirement.dart';
import 'package:atol_mobile/features/whatsapp/data/wa_providers.dart';
import 'package:atol_mobile/features/whatsapp/domain/wa_models.dart';
import 'package:atol_mobile/features/whatsapp/presentation/wa_conversations_screen.dart';
import 'package:atol_mobile/features/whatsapp/presentation/wa_template_picker.dart';
import 'package:atol_mobile/features/whatsapp/presentation/wa_thread_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';

import 'helpers/a11y_checks.dart';
import 'helpers/pump_app.dart';

class _Case {
  const _Case(
    this.name,
    this.flavor,
    this.build,
    this.overrides, {
    this.height = 900,
    this.act,
  });

  final String name;
  final Flavor flavor;
  final Widget Function() build;
  final List<Override> Function(String lang) overrides;
  final double height;
  final Future<void> Function(WidgetTester)? act;
}

String _t(String lang, String en, String hi) => lang == 'hi' ? hi : en;

final _now = DateTime.utc(2026, 12, 3, 5); // 10:30 IST

OutboxEntry _entry(
  String path, {
  String method = 'POST',
  String? body,
  OutboxStatus status = OutboxStatus.pending,
}) => OutboxEntry(
  id: path + (body ?? ''),
  idempotencyKey: path + (body ?? ''),
  method: method,
  path: path,
  body: body,
  createdAt: _now,
  attempts: 0,
  status: status,
);

VendorRequirementDetail _placement(String lang) =>
    VendorRequirementDetail.fromJson({
      'kind': 'PLACEMENT',
      'id': 'p1',
      'number': 'PL-1042',
      'status': 'POSTED',
      'priority': 'URGENT',
      'qtyRequired': 2,
      'loadingAt': '2026-12-05T04:30:00.000Z',
      'quoteDeadlineAt': '2026-12-04T10:00:00.000Z',
      'vehicleType': '32 ft MXL',
      'route': {
        'origin': _t(lang, 'Mumbai', 'मुंबई'),
        'destination': _t(lang, 'Delhi', 'दिल्ली'),
      },
    });

QuoteContext _ctx({
  List<Map<String, dynamic>> quotes = const [],
  bool hint = true,
}) => QuoteContext.fromJson({
  'quotes': quotes,
  'open': true,
  'quoteDeadlineAt': '2026-12-04T10:00:00.000Z',
  if (hint)
    'lastRateHint': {
      'totalPaise': 8200000,
      'at': '2026-11-20T04:00:00.000Z',
    },
});

Map<String, dynamic> _quoteJson(
  String id,
  String status, {
  int rev = 1,
  int rate = 8500000,
  bool late = false,
  String kind = 'PLACEMENT',
  String number = 'PL-1042',
  String? remarks,
}) => {
  'id': id,
  'status': status,
  'ratePaise': rate,
  'totalPaise': rate,
  'qtyAvailable': 2,
  'availability': 'NOW',
  'revisionNo': rev,
  'isLate': late,
  'locked': status == 'SELECTED',
  'remarks': remarks,
  'receivedAt': '2026-12-03T04:00:00.000Z',
  'requirement': {
    'kind': kind,
    'id': 'p1',
    'number': number,
    'quoteDeadlineAt': '2026-12-04T10:00:00.000Z',
  },
};

List<Override> _quoteOverrides(
  String lang, {
  QuoteContext? ctx,
  List<OutboxEntry> unsent = const [],
}) => [
  vendorRequirementDetailProvider.overrideWith(
    (ref, key) async => Cached(_placement(lang)),
  ),
  quoteContextProvider.overrideWith(
    (ref, key) async => Cached(ctx ?? _ctx()),
  ),
  unsentEntriesProvider.overrideWith((ref) => Stream.value(unsent)),
];

TeamRequirement _teamReq(String lang) => TeamRequirement.fromEnquiry({
  'id': 'e1',
  'number': 'EN-2081',
  'status': 'QUOTING',
  'priority': 'URGENT',
  'totalQty': 3,
  'createdAt': '2026-12-03T04:00:00.000Z',
  'client': const {'name': 'Tata Steel Ltd'},
  'enquiryLines': [
    {
      'id': 'l1',
      'qty': 2,
      'loadingAt': '2026-12-05T04:30:00.000Z',
      'vehicleType': const {'name': '32 ft MXL'},
      'route': {
        'origin': {'name': _t(lang, 'Mumbai', 'मुंबई')},
        'destination': {'name': _t(lang, 'Delhi', 'दिल्ली')},
      },
    },
  ],
});

AtolTask _task(
  String id,
  String type, {
  String status = 'OPEN',
  int? ackSec,
  int? sec,
  bool overdue = false,
  int level = 0,
  bool ack = true,
  String? number,
  String? who,
  List<Map<String, dynamic>> steps = const [],
}) => AtolTask.fromJson({
  'id': id,
  'type': type,
  'status': status,
  'priority': 'NORMAL',
  'escalationLevel': level,
  'overdue': overdue,
  'ackRemainingSec': ackSec,
  'remainingSec': sec,
  'dueAt': '2026-12-03T09:00:00.000Z',
  'requirement': number == null
      ? null
      : {'kind': 'PLACEMENT', 'id': 'p1', 'number': number},
  'branch': const {'id': 'b', 'name': 'Mumbai'},
  'assignee': {'id': 'e', 'name': who ?? 'Ramesh Kumar'},
  'actions': {'acknowledge': ack, 'escalate': true},
  'escalations': steps,
}, now: _now);

List<AtolTask> _tasks() => [
  _task(
    't1',
    'BRANCH_ACK',
    ackSec: -4500,
    overdue: true,
    level: 1,
    number: 'PL-1042',
  ),
  _task('t2', 'BRANCH_ACK', ackSec: 900, number: 'EN-2081'),
  _task(
    't3',
    'QUOTE_COLLECTION',
    status: 'ACKNOWLEDGED',
    sec: 9000,
    number: 'PL-1039',
    ack: false,
  ),
  _task(
    't4',
    'RATE_TO_CLIENT',
    status: 'ACKNOWLEDGED',
    sec: 100000,
    number: 'EN-2079',
    ack: false,
  ),
];

AtolTask _taskDetail(String lang) => _task(
  't1',
  'BRANCH_ACK',
  ackSec: -4500,
  overdue: true,
  level: 2,
  number: 'PL-1042',
  steps: [
    {
      'level': 1,
      'reason': 'ACK_OVERDUE',
      'firedAt': '2026-12-03T04:30:00.000Z',
      'acknowledgedAt': '2026-12-03T04:40:00.000Z',
      'targetEmployee': {
        'id': 'm',
        'name': _t(lang, 'Anil Mehta', 'अनिल मेहता'),
      },
      'acknowledgedBy': {
        'id': 'm',
        'name': _t(lang, 'Anil Mehta', 'अनिल मेहता'),
      },
    },
    {
      'level': 2,
      'reason': 'ACK_OVERDUE',
      'firedAt': '2026-12-03T05:00:00.000Z',
      'targetEmployee': {
        'id': 's',
        'name': _t(lang, 'Sunita Rao', 'सुनीता राव'),
      },
    },
  ],
);

List<WaConversation> _convs(String lang) => [
  WaConversation.fromJson({
    'id': 'c1',
    'contactPhone': '919811100001',
    'status': 'ASSIGNED',
    'unreadCount': 3,
    'windowOpen': true,
    'replyOverdue': true,
    'vendor': {
      'firm': _t(lang, 'Kumar Roadlines', 'कुमार रोडलाइन्स'),
      'language': 'HI',
    },
    'vendorContact': {'name': _t(lang, 'Ramesh Kumar', 'रमेश कुमार')},
    'lastMessageAt': '2026-12-03T04:40:00.000Z',
    'lastMessage': {
      'body': _t(
        lang,
        '85000 per vehicle, 2 vehicles ready',
        '85000 हर गाड़ी, 2 गाड़ी तैयार',
      ),
      'type': 'TEXT',
      'direction': 'IN',
    },
  }),
  WaConversation.fromJson({
    'id': 'c2',
    'contactPhone': '919822200002',
    'status': 'REPLIED',
    'unreadCount': 0,
    'windowOpen': false,
    'replyOverdue': false,
    'vendor': {
      'firm': _t(lang, 'Shree Transport', 'श्री ट्रांसपोर्ट'),
      'language': 'EN',
    },
    'lastMessageAt': '2026-12-01T04:40:00.000Z',
    'lastMessage': {
      'body': _t(lang, 'Thank you', 'धन्यवाद'),
      'type': 'TEXT',
      'direction': 'OUT',
    },
  }),
  WaConversation.fromJson(const {
    'id': 'c3',
    'contactPhone': '919833300003',
    'status': 'NEW',
    'unreadCount': 1,
    'windowOpen': true,
    'replyOverdue': false,
    'lastMessageAt': '2026-12-03T04:55:00.000Z',
    'lastMessage': {'type': 'IMAGE', 'direction': 'IN'},
  }),
];

WaConversation _conv(String lang, {required bool open}) =>
    WaConversation.fromJson({
      'id': 'c1',
      'contactPhone': '919811100001',
      'status': 'ASSIGNED',
      'unreadCount': 0,
      'windowOpen': open,
      'replyOverdue': false,
      'vendor': {
        'firm': _t(lang, 'Kumar Roadlines', 'कुमार रोडलाइन्स'),
        'language': 'HI',
      },
    });

List<WaMessage> _messages(String lang) => [
  WaMessage.fromJson({
    'id': 'm4',
    'direction': 'IN',
    'type': 'TEXT',
    'body': _t(
      lang,
      'Can you take Mumbai to Delhi for 85000?',
      'मुंबई से दिल्ली 85000 में हो जाएगा?',
    ),
    'status': 'DELIVERED',
    'timestamp': '2026-12-03T04:40:00.000Z',
  }),
  WaMessage.fromJson({
    'id': 'm3',
    'direction': 'OUT',
    'type': 'TEXT',
    'body': _t(
      lang,
      'Please send your best rate.',
      'कृपया अपना सबसे अच्छा रेट भेजें।',
    ),
    'status': 'READ',
    'timestamp': '2026-12-03T04:30:00.000Z',
  }),
  WaMessage.fromJson({
    'id': 'm2',
    'direction': 'OUT',
    'type': 'TEXT',
    'body': _t(lang, 'Hello, rate for tomorrow?', 'नमस्ते, कल का रेट?'),
    'status': 'FAILED',
    'timestamp': '2026-12-03T04:20:00.000Z',
  }),
  WaMessage.fromJson(const {
    'id': 'm1',
    'direction': 'IN',
    'type': 'IMAGE',
    'status': 'DELIVERED',
    'timestamp': '2026-12-03T04:10:00.000Z',
  }),
];

List<WaTemplate> _templates(String lang) => [
  WaTemplate.fromJson({
    'id': 't1',
    'code': 'quote_request',
    'language': 'HI',
    'variables': const ['name', 'route'],
    'body': _t(
      lang,
      'Hello {{name}}, please send your rate for {{route}}.',
      'नमस्ते {{name}}, {{route}} के लिए अपना रेट भेजें।',
    ),
  }),
  WaTemplate.fromJson({
    'id': 't2',
    'code': 'reminder',
    'language': 'HI',
    'variables': const <String>[],
    'body': _t(
      lang,
      'Reminder: quote time ends soon.',
      'याद दिलाना: कोटेशन का समय जल्दी खत्म होगा।',
    ),
  }),
];

List<AppNotification> _notifs(String lang) => [
  AppNotification.fromJson(const {
    'id': 'n1',
    'type': 'task.assigned',
    'titleKey': 'notif.task.assigned.title',
    'severity': 'CRITICAL',
    'requiresAck': true,
    'entityType': 'Task',
    'entityId': 't1',
    'createdAt': '2026-12-03T04:50:00.000Z',
  }),
  AppNotification.fromJson(const {
    'id': 'n2',
    'type': 'wa.message_assigned',
    'titleKey': 'notif.wa.message_assigned.title',
    'bodyKey': 'notif.wa.message_assigned.body',
    'severity': 'INFO',
    'entityType': 'WaConversation',
    'entityId': 'c1',
    'createdAt': '2026-12-03T04:30:00.000Z',
  }),
  AppNotification.fromJson(const {
    'id': 'n3',
    'type': 'wa',
    'titleKey': 'notif.wa.budget_80.title',
    'bodyKey': 'notif.wa.budget_80.body',
    'params': {'month': '2026-12', 'percent': 80},
    'severity': 'WARN',
    'readAt': '2026-12-03T04:35:00.000Z',
    'createdAt': '2026-12-02T10:00:00.000Z',
  }),
  AppNotification.fromJson(const {
    'id': 'n4',
    'type': 'message.failed',
    'titleKey': 'notif.message.failed.title',
    'bodyKey': 'notif.message.failed.body',
    'params': {'code': '131026'},
    'severity': 'INFO',
    'readAt': '2026-12-02T11:00:00.000Z',
    'createdAt': '2026-12-01T10:00:00.000Z',
  }),
];

Future<void> _fillRate(WidgetTester t) async {
  await t.enterText(find.byType(TextFormField).first, '85000');
  await t.pump();
}

final _cases = <_Case>[
  _Case(
    'quote_empty',
    Flavor.partner,
    () => const QuoteScreen(kind: 'placement', id: 'p1'),
    _quoteOverrides,
    height: 1250,
  ),
  _Case(
    'quote_filled',
    Flavor.partner,
    () => const QuoteScreen(kind: 'placement', id: 'p1'),
    _quoteOverrides,
    height: 1250,
    act: (t) async {
      await _fillRate(t);
      await t.enterText(find.byType(TextFormField).last, 'Tarpaulin available');
      await t.pump();
    },
  ),
  _Case(
    'quote_error',
    Flavor.partner,
    () => const QuoteScreen(kind: 'placement', id: 'p1'),
    _quoteOverrides,
    height: 1250,
    act: (t) async {
      final send = find.byType(FilledButton).last;
      await t.ensureVisible(send);
      await t.tap(send);
      await t.pumpAndSettle();
    },
  ),
  _Case(
    'quote_not_sent',
    Flavor.partner,
    () => const QuoteScreen(kind: 'placement', id: 'p1'),
    (lang) => _quoteOverrides(
      lang,
      unsent: [
        _entry(
          '/vendor/quotes',
          body: '{"placementId":"p1","ratePaise":8500000,"qtyAvailable":2}',
        ),
      ],
    ),
    height: 1250,
  ),
  _Case(
    'quote_edit',
    Flavor.partner,
    () => const QuoteScreen(kind: 'placement', id: 'p1', quoteId: 'q1'),
    (lang) => _quoteOverrides(
      lang,
      ctx: _ctx(
        quotes: [
          _quoteJson(
            'q1',
            'SUBMITTED',
            rev: 2,
            remarks: _t(lang, 'Tarpaulin available', 'तिरपाल उपलब्ध है'),
          ),
        ],
        hint: false,
      ),
    ),
    height: 1250,
  ),
  _Case(
    'my_quotes',
    Flavor.partner,
    MyQuotesScreen.new,
    (lang) => [
      myQuotesProvider.overrideWith(
        (ref) async => Cached([
          MyQuote.fromJson(_quoteJson('q1', 'SUBMITTED', rev: 2)),
          MyQuote.fromJson(
            _quoteJson('q2', 'SUBMITTED', late: true, number: 'PL-1040'),
          ),
          MyQuote.fromJson(_quoteJson('q3', 'SELECTED', number: 'PL-1039')),
          MyQuote.fromJson(
            _quoteJson(
              'q4',
              'NOT_SELECTED',
              kind: 'ENQUIRY',
              number: 'EN-2070',
            ),
          ),
          MyQuote.fromJson(_quoteJson('q5', 'WITHDRAWN', number: 'PL-1031')),
        ]),
      ),
      unsentEntriesProvider.overrideWith(
        (ref) => Stream.value([
          _entry('/vendor/quotes/q1', method: 'PATCH', body: '{}'),
          _entry(
            '/vendor/quotes',
            body: '{"placementId":"p9","ratePaise":9100000}',
          ),
        ]),
      ),
    ],
    height: 2200,
  ),
  _Case(
    'assisted_quote',
    Flavor.team,
    () => AssistedQuoteScreen(requirement: _teamReq('en')),
    (lang) => [
      recipientVendorsProvider.overrideWith(
        (ref, key) async => const [
          RecipientVendor(vendorId: 'v1', firm: 'Kumar Roadlines'),
        ],
      ),
    ],
    height: 1400,
    act: (t) async {
      final send = find.byType(FilledButton).last;
      await t.ensureVisible(send);
      await t.tap(send);
      await t.pumpAndSettle();
    },
  ),
  _Case(
    'tasks',
    Flavor.team,
    TasksScreen.new,
    (lang) => [
      tasksListProvider.overrideWith((ref, team) async => Cached(_tasks())),
      nowTickProvider.overrideWith((ref) => Stream.value(_now)),
      unsentEntriesProvider.overrideWith(
        (ref) => Stream.value([_entry('/tasks/t2/acknowledge')]),
      ),
    ],
    height: 1900,
  ),
  _Case(
    'task_detail',
    Flavor.management,
    () => const TaskDetailScreen(id: 't1'),
    (lang) => [
      taskDetailProvider.overrideWith(
        (ref, id) async => Cached(_taskDetail(lang)),
      ),
      nowTickProvider.overrideWith((ref) => Stream.value(_now)),
    ],
    height: 1400,
  ),
  _Case(
    'wa_list',
    Flavor.team,
    WaConversationsScreen.new,
    (lang) => [
      waConversationsProvider.overrideWith((ref) async => _convs(lang)),
    ],
    height: 1250,
  ),
  _Case(
    'wa_thread',
    Flavor.team,
    () => const WaThreadScreen(id: 'c1'),
    (lang) => [
      waConversationProvider.overrideWith(
        (ref, id) async => _conv(lang, open: true),
      ),
      waMessagesProvider.overrideWith(
        (ref, id) async => (items: _messages(lang), next: null),
      ),
    ],
  ),
  _Case(
    'wa_thread_closed',
    Flavor.team,
    () => const WaThreadScreen(id: 'c1'),
    (lang) => [
      waConversationProvider.overrideWith(
        (ref, id) async => _conv(lang, open: false),
      ),
      waMessagesProvider.overrideWith(
        (ref, id) async => (items: _messages(lang), next: null),
      ),
    ],
  ),
  _Case(
    'wa_templates',
    Flavor.team,
    () => const WaTemplatePickerScreen(language: 'HI'),
    (lang) => [
      waTemplatesProvider.overrideWith(
        (ref, l) async => _templates(lang),
      ),
    ],
  ),
  _Case(
    'notifications',
    Flavor.team,
    NotificationsScreen.new,
    (lang) => [
      notificationsProvider.overrideWith(
        (ref) async => Cached(_notifs(lang)),
      ),
    ],
    height: 1250,
  ),
];

void main() {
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
          await pumpApp(
            t,
            c.build(),
            flavor: c.flavor,
            language: lang,
            textScale: scale,
            overrides: [
              tokenStoreProvider.overrideWithValue(
                MemoryTokenStore()
                  ..refresh = 'r'
                  ..name = 'Ramesh Kumar',
              ),
              offlineProvider.overrideWith((ref) => Stream.value(false)),
              ...c.overrides(lang),
            ],
          );
          await t.pump(const Duration(milliseconds: 800));
          await t.pump(const Duration(milliseconds: 100));
          if (c.act != null) await c.act!(t);
          // Let floating labels and error lines finish animating.
          await t.pump(const Duration(milliseconds: 600));

          expect(t.takeException(), isNull, reason: 'overflow / build error');
          expectNoTruncation(t);
          expectTouchTargets(t);
          expectNoFieldOverlap(t);
          await expectLater(
            find.byType(MaterialApp),
            matchesGoldenFile('goldens/s4_$tag.png'),
          );
        });
      }
    }
  }
}
