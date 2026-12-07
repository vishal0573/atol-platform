// "Needs reassignment" tag and filter on the mobile task list and detail.
import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/features/tasks/data/tasks_providers.dart';
import 'package:atol_mobile/features/tasks/domain/task_models.dart';
import 'package:atol_mobile/features/tasks/presentation/task_detail_screen.dart';
import 'package:atol_mobile/features/tasks/presentation/tasks_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/pump_app.dart';

final _now = DateTime.utc(2026, 12, 3, 5);

AtolTask _task(String id, {bool flagged = false}) => AtolTask.fromJson({
  'id': id,
  'type': 'BRANCH_ACK',
  'status': 'OPEN',
  'priority': 'NORMAL',
  'escalationLevel': 0,
  'overdue': false,
  'ackRemainingSec': 900,
  'dueAt': '2026-12-03T09:00:00.000Z',
  'requirement': {'kind': 'PLACEMENT', 'id': 'p$id', 'number': 'PL-$id'},
  'branch': const {'id': 'b', 'name': 'Mumbai'},
  'assignee': const {'id': 'e', 'name': 'Ramesh Kumar'},
  'actions': const {'acknowledge': true, 'escalate': true, 'reassign': true},
  'reassignFlaggedAt': flagged ? '2026-12-03T04:00:00.000Z' : null,
}, now: _now);

void main() {
  testWidgets('list: only flagged tasks carry the tag; the filter narrows', (
    t,
  ) async {
    t.view
      ..physicalSize = const Size(720, 2400)
      ..devicePixelRatio = 2;
    addTearDown(t.view.reset);
    await pumpApp(
      t,
      const TasksScreen(),
      flavor: Flavor.team,
      overrides: [
        tasksListProvider.overrideWith(
          (ref, team) async => Cached([_task('1', flagged: true), _task('2')]),
        ),
        nowTickProvider.overrideWith((ref) => Stream.value(_now)),
        unsentEntriesProvider.overrideWith((ref) => Stream.value(const [])),
        offlineProvider.overrideWith((ref) => Stream.value(false)),
      ],
    );
    await t.pump(const Duration(milliseconds: 500));
    expect(find.text('PL-1'), findsOneWidget);
    expect(find.text('PL-2'), findsOneWidget);
    // tag = icon + text, once (the filter row has its own, longer text)
    expect(find.text('Needs reassignment'), findsOneWidget);
    expect(find.byIcon(Icons.switch_account), findsNWidgets(2)); // tag + filter

    await t.tap(find.text('Needs reassignment only'));
    await t.pump();
    expect(find.text('PL-1'), findsOneWidget);
    expect(find.text('PL-2'), findsNothing);
  });

  testWidgets('detail: tag and the explaining note, in Hindi too', (t) async {
    t.view
      ..physicalSize = const Size(720, 2400)
      ..devicePixelRatio = 2;
    addTearDown(t.view.reset);
    await pumpApp(
      t,
      const TaskDetailScreen(id: '1'),
      flavor: Flavor.management,
      language: 'hi',
      overrides: [
        taskDetailProvider.overrideWith(
          (ref, id) async => Cached(_task('1', flagged: true)),
        ),
        nowTickProvider.overrideWith((ref) => Stream.value(_now)),
      ],
    );
    await t.pump(const Duration(milliseconds: 500));
    expect(find.text('किसी और को देना ज़रूरी'), findsOneWidget);
    expect(find.textContaining('मैनेजर इसे किसी और को दें'), findsOneWidget);
  });
}
