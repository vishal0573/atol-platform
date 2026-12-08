// Management app: pending change requests in the approvals queue (G1, D-91)
// and the change history of a record. Real repositories over the fake HTTP
// adapter, so a screen test also checks the request it sends.
import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/storage/token_store.dart';
import 'package:atol_mobile/features/approvals/data/approvals_providers.dart';
import 'package:atol_mobile/features/approvals/data/approvals_repository.dart';
import 'package:atol_mobile/features/approvals/domain/approval_models.dart';
import 'package:atol_mobile/features/approvals/presentation/approval_detail_screen.dart';
import 'package:atol_mobile/features/approvals/presentation/approvals_screen.dart';
import 'package:atol_mobile/features/history/data/history_providers.dart';
import 'package:atol_mobile/features/history/data/history_repository.dart';
import 'package:atol_mobile/features/history/domain/history_models.dart';
import 'package:atol_mobile/features/history/presentation/record_history_screen.dart';
import 'package:dio/dio.dart';
import 'package:drift/drift.dart' show driftRuntimeOptions;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';

import 'helpers/a11y_checks.dart';
import 'helpers/fake_api.dart';
import 'helpers/pump_app.dart';
import 'helpers/s5_fixtures.dart';

typedef _R = ResponseBody Function(RequestOptions);

_R _ok(Object? body) =>
    (o) => jsonResponse(200, body);

Map<String, dynamic> _page(List<Object> data, {String? next}) => {
  'data': data,
  'meta': {'nextCursor': next, 'page': 1, 'totalPages': 1},
};

Map<String, dynamic> _change({
  String id = 'c1',
  String kind = 'ROLE_PERMISSIONS',
  String title = 'Zonal Head',
  String? stale,
  String? op,
  List<Map<String, dynamic>>? diff,
}) => {
  'key': 'CHANGE_REQUEST:$id',
  'type': 'CHANGE_REQUEST',
  'entityId': id,
  'title': title,
  'subtype': kind,
  'requestedByName': 'Meera Kapoor',
  'requestedAt': '2026-12-01T05:00:00.000Z',
  'note': 'Needed for the new zone',
  'approvePath': '/approvals/$id/approve',
  'rejectPath': '/approvals/$id/reject',
  'reasonRequiredOnReject': true,
  'detail': {
    'kind': kind,
    'diff':
        diff ??
        [
          {
            'field': 'added',
            'after': ['vendors.view', 'quotes.view'],
          },
          {
            'field': 'removed',
            'before': ['reports.export'],
          },
        ],
    'stale': ?stale,
    'op': ?op,
  },
};

Future<void> _settle(WidgetTester t) async {
  await t.pump(const Duration(milliseconds: 600));
  await t.pump(const Duration(milliseconds: 600));
}

Future<S5Env> _open(
  WidgetTester t,
  Widget screen,
  Map<String, _R> routes, {
  String language = 'en',
}) async {
  t.view
    ..physicalSize = const Size(720, 2400)
    ..devicePixelRatio = 2;
  addTearDown(t.view.reset);
  final e = S5Env(routed(routes));
  await pumpApp(
    t,
    screen,
    flavor: Flavor.management,
    language: language,
    overrides: <Override>[
      tokenStoreProvider.overrideWithValue(MemoryTokenStore()..refresh = 'r'),
      offlineProvider.overrideWith((ref) => Stream.value(false)),
      unsentEntriesProvider.overrideWith(
        (ref) => Stream.value(const <OutboxEntry>[]),
      ),
      approvalsRepositoryProvider.overrideWithValue(
        ApprovalsRepository(dio: e.dio, cache: e.cache),
      ),
      historyRepositoryProvider.overrideWithValue(
        HistoryRepository(dio: e.dio),
      ),
    ],
  );
  await _settle(t);
  return e;
}

void main() {
  driftRuntimeOptions.dontWarnAboutMultipleDatabases = true;

  test('a change request keeps its kind, diff and stale flag', () {
    final a = PendingApproval.tryParse(_change(stale: 'NO_CHANGE'))!;
    expect(a.type, ApprovalType.changeRequest);
    expect(a.isChangeRequest, isTrue);
    expect(a.subtype, 'ROLE_PERMISSIONS');
    expect(a.changes, hasLength(2));
    expect(a.changes.first.field, 'added');
    expect(a.stale, 'NO_CHANGE');
    expect(a.canApprove, isFalse);
    expect(PendingApproval.tryParse(_change())!.canApprove, isTrue);
  });

  group('change requests in the approvals queue', () {
    testWidgets('are listed with what, who and when, icon and text', (t) async {
      await _open(t, const ApprovalsScreen(), {
        'GET /approvals/pending': _ok(
          _page([
            _change(),
            _change(
              id: 'c2',
              kind: 'SETTING',
              title: 'ai.enabled',
              diff: [
                {'field': 'ai.enabled', 'before': false, 'after': true},
              ],
            ),
          ]),
        ),
      });
      expect(find.text('Change request'), findsNWidgets(2));
      expect(find.text('Zonal Head'), findsOneWidget);
      expect(find.text('Role permissions'), findsOneWidget);
      expect(find.text('Setting'), findsOneWidget);
      expect(find.textContaining('Meera Kapoor'), findsNWidgets(2));
      expect(find.byIcon(Icons.edit_note), findsNWidgets(2));
      expectTouchTargets(t);
    });

    testWidgets('Hindi', (t) async {
      await _open(t, const ApprovalsScreen(), {
        'GET /approvals/pending': _ok(_page([_change()])),
      }, language: 'hi');
      expect(find.text('बदलाव का अनुरोध'), findsOneWidget);
      expect(find.text('भूमिका की अनुमतियाँ'), findsOneWidget);
    });
  });

  group('change request detail', () {
    PendingApproval item({String? stale, List<Map<String, dynamic>>? diff}) =>
        PendingApproval.tryParse(_change(stale: stale, diff: diff))!;

    testWidgets('shows old and new values and approves after confirming', (
      t,
    ) async {
      final e = await _open(
        t,
        ApprovalDetailScreen(
          approval: item(
            diff: [
              {'field': 'ai.enabled', 'before': false, 'after': true},
              {
                'field': 'ai.models',
                'after': ['fast', 'deep'],
              },
            ],
          ),
        ),
        {
          'POST /approvals/c1/approve': _ok({'id': 'c1', 'status': 'APPROVED'}),
        },
      );
      expect(find.text('What will change'), findsOneWidget);
      expect(find.text('ai.enabled'), findsOneWidget);
      expect(find.textContaining('No'), findsWidgets);
      expect(find.textContaining('Yes'), findsWidgets);
      expect(find.textContaining('fast, deep'), findsOneWidget);
      expect(find.text('Needed for the new zone'), findsOneWidget);
      await t.tap(find.text('Approve'));
      await t.pump();
      await t.pump();
      await t.tap(find.text('Yes, approve'));
      await _settle(t);
      final post = e.adapter.requests.singleWhere((r) => r.method == 'POST');
      expect(post.path, '/approvals/c1/approve');
    });

    testWidgets('permission sets show added and removed lists', (t) async {
      await _open(t, ApprovalDetailScreen(approval: item()), const {});
      expect(find.textContaining('vendors.view, quotes.view'), findsOneWidget);
      expect(find.textContaining('reports.export'), findsOneWidget);
      expect(find.text('Will be added'), findsWidgets);
      expect(find.text('Will be removed'), findsWidgets);
    });

    testWidgets('reject needs a reason and sends it as note', (t) async {
      final e = await _open(t, ApprovalDetailScreen(approval: item()), {
        'POST /approvals/c1/reject': _ok({'id': 'c1', 'status': 'REJECTED'}),
      });
      await t.tap(find.text('Reject'));
      await t.pump();
      await t.pump();
      await t.tap(find.widgetWithText(FilledButton, 'Reject'));
      await t.pump();
      expect(
        find.text('Write the reason (at least 5 letters)'),
        findsOneWidget,
      );
      expect(e.adapter.requests.where((r) => r.method == 'POST'), isEmpty);
      await t.enterText(
        find.byKey(const Key('rejectReason')),
        'Too wide a change',
      );
      await t.tap(find.widgetWithText(FilledButton, 'Reject'));
      await _settle(t);
      final post = e.adapter.requests.singleWhere((r) => r.method == 'POST');
      expect(post.path, '/approvals/c1/reject');
      expect(post.data, {'note': 'Too wide a change'});
    });

    testWidgets(
      'a request that can no longer be applied can only be rejected',
      (
        t,
      ) async {
        await _open(
          t,
          ApprovalDetailScreen(
            approval: item(stale: 'NO_CHANGE', diff: const []),
          ),
          const {},
        );
        expect(find.textContaining('already in place'), findsOneWidget);
        final approve = t.widget<FilledButton>(
          find.ancestor(
            of: find.text('Approve'),
            matching: find.byType(FilledButton),
          ),
        );
        expect(approve.onPressed, isNull);
      },
    );

    testWidgets('the requester cannot decide: the refusal is shown', (t) async {
      await _open(t, ApprovalDetailScreen(approval: item()), {
        'POST /approvals/c1/approve': (o) =>
            jsonResponse(403, problem('SELF_APPROVAL_FORBIDDEN', 403)),
      });
      await t.tap(find.text('Approve'));
      await t.pump();
      await t.pump();
      await t.tap(find.text('Yes, approve'));
      await _settle(t);
      expect(find.byIcon(Icons.error_outline), findsOneWidget);
    });
  });

  group('organisation and unknown change kinds', () {
    testWidgets('a new branch shows its label, operation and proposed values', (
      t,
    ) async {
      await _open(
        t,
        ApprovalDetailScreen(
          approval: PendingApproval.tryParse(
            _change(
              kind: 'ORG_STRUCTURE',
              title: 'Nashik',
              op: 'BRANCH_CREATE',
              diff: [
                {'field': 'name', 'after': 'Nashik'},
                {'field': 'isActive', 'after': true},
              ],
            ),
          )!,
        ),
        const {},
      );
      expect(find.text('Organisation structure'), findsWidgets);
      expect(find.text('Add a branch'), findsOneWidget);
      expect(find.text('Nashik'), findsWidgets);
      expect(
        find.textContaining('Will be set to', findRichText: true),
        findsNWidgets(2),
      );
      expect(find.textContaining('Yes'), findsWidgets);
    });

    testWidgets('Hindi labels for an employee change', (t) async {
      await _open(
        t,
        ApprovalDetailScreen(
          approval: PendingApproval.tryParse(
            _change(
              kind: 'EMPLOYEES',
              title: 'Anil Mehta',
              op: 'EMPLOYEE_DEACTIVATE',
              diff: [
                {'field': 'status', 'before': 'ACTIVE', 'after': 'EXITED'},
              ],
            ),
          )!,
        ),
        const {},
        language: 'hi',
      );
      expect(find.text('कर्मचारी'), findsWidgets);
      expect(find.text('कर्मचारी को निष्क्रिय करें'), findsOneWidget);
    });

    testWidgets(
      'a role, ladder and trend-alert change show their labels (English)',
      (
        t,
      ) async {
        final cases = <List<String>>[
          ['ROLE_ADMIN', 'ROLE_CREATE', 'Roles and user roles', 'Add a role'],
          [
            'ESCALATION_LADDER',
            'LADDER_SAVE',
            'Escalation ladder',
            'Save the escalation ladder',
          ],
          [
            'TREND_ALERTS',
            'TREND_CONFIG',
            'Trend alerts',
            'Change the trend alert settings',
          ],
          [
            'SETTING_RESET',
            'SETTING_RESET',
            'Setting reset',
            'Remove a setting override',
          ],
        ];
        for (final c in cases) {
          await _open(
            t,
            ApprovalDetailScreen(
              approval: PendingApproval.tryParse(
                _change(
                  kind: c[0],
                  title: 'Item',
                  op: c[1],
                  diff: [
                    {'field': 'name', 'after': 'X'},
                  ],
                ),
              )!,
            ),
            const {},
          );
          expect(find.text(c[2]), findsWidgets, reason: c[0]);
          expect(find.text(c[3]), findsOneWidget, reason: c[1]);
        }
      },
    );

    testWidgets('Hindi labels for a ladder change', (t) async {
      await _open(
        t,
        ApprovalDetailScreen(
          approval: PendingApproval.tryParse(
            _change(
              kind: 'ESCALATION_LADDER',
              title: 'escalation-ladder',
              op: 'LADDER_SAVE',
              diff: [
                {'field': 'timeBasis', 'before': 'AUTO', 'after': 'WORKING'},
              ],
            ),
          )!,
        ),
        const {},
        language: 'hi',
      );
      expect(find.text('एस्केलेशन सीढ़ी'), findsWidgets);
      expect(find.text('एस्केलेशन सीढ़ी सेव करें'), findsOneWidget);
    });

    testWidgets(
      'a kind this app does not know still opens as a change request',
      (
        t,
      ) async {
        final a = PendingApproval.tryParse(
          _change(
            kind: 'FUTURE_KIND',
            title: 'Something new',
            op: 'FUTURE_OP',
            stale: 'UNKNOWN_KIND',
            diff: [
              {'field': 'colour', 'before': 'red', 'after': 'blue'},
            ],
          ),
        )!;
        expect(a.type, ApprovalType.changeRequest);
        await _open(t, ApprovalDetailScreen(approval: a), const {});
        expect(find.text('Change request'), findsWidgets);
        expect(find.text('Something new'), findsOneWidget);
        expect(find.text('colour'), findsOneWidget);
        expect(find.text('Operation'), findsNothing);
        expect(find.textContaining('can no longer be applied'), findsOneWidget);
        final approve = t.widget<FilledButton>(
          find.ancestor(
            of: find.text('Approve'),
            matching: find.byType(FilledButton),
          ),
        );
        expect(approve.onPressed, isNull);
      },
    );

    testWidgets('the queue lists an unknown kind with the generic label', (
      t,
    ) async {
      await _open(t, const ApprovalsScreen(), {
        'GET /approvals/pending': _ok(
          _page([_change(kind: 'FUTURE_KIND', title: 'Something new')]),
        ),
      });
      expect(find.text('Change request'), findsNWidgets(2));
    });
  });

  group('record history', () {
    Map<String, dynamic> entry(String id, String action, {String? actor}) => {
      'id': id,
      'at': '2026-12-02T05:00:00.000Z',
      'action': action,
      'actorName': actor,
      'diff': action == 'UPDATE'
          ? [
              {'field': 'status', 'before': 'OPEN', 'after': 'DONE'},
              {'field': 'note', 'after': 'Called'},
            ]
          : <Object>[],
    };

    testWidgets('lists who changed what, newest first, then loads older', (
      t,
    ) async {
      final cursors = <String?>[];
      await _open(t, const RecordHistoryScreen(entity: 'Task', id: 't1'), {
        'GET /audit/records/Task/t1': (o) {
          final c = o.queryParameters['cursor'] as String?;
          cursors.add(c);
          return jsonResponse(
            200,
            c == null
                ? _page([entry('a', 'UPDATE', actor: 'Ravi')], next: 'n1')
                : _page([entry('b', 'CREATE', actor: 'Meera')]),
          );
        },
      });
      expect(find.text('Changed'), findsOneWidget);
      expect(find.textContaining('by Ravi'), findsOneWidget);
      expect(find.textContaining('OPEN to DONE'), findsOneWidget);
      expect(find.textContaining('set to Called'), findsOneWidget);
      expectTouchTargets(t);
      await t.tap(find.text('Show older changes'));
      await _settle(t);
      expect(find.text('Created'), findsOneWidget);
      expect(find.text('Show older changes'), findsNothing);
      expect(cursors, [null, 'n1']);
    });

    testWidgets('empty, error with retry, not found, no access', (t) async {
      await _open(t, const RecordHistoryScreen(entity: 'Task', id: 't1'), {
        'GET /audit/records/Task/t1': _ok(_page([])),
      });
      expect(find.text('No changes recorded'), findsOneWidget);
    });

    testWidgets('a server error shows retry', (t) async {
      await _open(t, const RecordHistoryScreen(entity: 'Task', id: 't1'), {
        'GET /audit/records/Task/t1': (o) =>
            jsonResponse(500, problem('INTERNAL_ERROR', 500)),
      });
      expect(find.text('Try again'), findsOneWidget);
    });

    testWidgets('outside my scope reads as not found', (t) async {
      await _open(t, const RecordHistoryScreen(entity: 'Task', id: 't1'), {
        'GET /audit/records/Task/t1': (o) =>
            jsonResponse(404, problem('NOT_FOUND', 404)),
      });
      expect(find.byIcon(Icons.search_off), findsOneWidget);
    });

    testWidgets('no permission shows the access view', (t) async {
      await _open(t, const RecordHistoryScreen(entity: 'Task', id: 't1'), {
        'GET /audit/records/Task/t1': (o) =>
            jsonResponse(403, problem('FORBIDDEN', 403)),
      });
      expect(find.text('You do not have access'), findsOneWidget);
    });

    test('HistoryEntry.fromJson maps the audit action', () {
      expect(
        HistoryEntry.fromJson(entry('x', 'DEACTIVATE')).action,
        HistoryAction.remove,
      );
      expect(
        HistoryEntry.fromJson(entry('x', 'LOGIN')).action,
        HistoryAction.other,
      );
    });
  });
}
