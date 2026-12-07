import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/last_updated_note.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/skeleton_list.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/features/requirements/presentation/requirement_detail_screen.dart';
import 'package:atol_mobile/features/tasks/data/tasks_providers.dart';
import 'package:atol_mobile/features/tasks/data/tasks_repository.dart';
import 'package:atol_mobile/features/tasks/domain/task_models.dart';
import 'package:atol_mobile/features/tasks/presentation/task_widgets.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Tasks (ATOL-418): my tasks with a live countdown, overdue first and
/// highlighted (icon, colour and text), one-tap acknowledge. Managers can
/// switch to their team's tasks.
class TasksScreen extends ConsumerStatefulWidget {
  const TasksScreen({super.key});

  @override
  ConsumerState<TasksScreen> createState() => _TasksScreenState();
}

class _TasksScreenState extends ConsumerState<TasksScreen> {
  bool _team = false;
  bool _flaggedOnly = false;
  final _busy = <String>{};

  Future<void> _ack(AtolTask t) async {
    if (_busy.contains(t.id)) return;
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy.add(t.id));
    try {
      final r = await ref.read(tasksRepositoryProvider).acknowledge(t.id);
      if (!mounted) return;
      messenger.showSnackBar(
        SnackBar(
          content: Text(
            r.sent
                ? l.task_acknowledged
                : r.queued
                ? l.outbox_saved_will_send
                : rejectionMessage(l, r.code),
          ),
        ),
      );
      ref
        ..invalidate(tasksListProvider(_team))
        ..invalidate(taskDetailProvider(t.id));
    } finally {
      if (mounted) setState(() => _busy.remove(t.id));
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final list = ref.watch(tasksListProvider(_team));
    final unsent = ref.watch(unsentEntriesProvider).value ?? const [];
    final now = ref.watch(nowTickProvider).value ?? DateTime.now();
    return Scaffold(
      appBar: AtolAppBar(title: l.tasks_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
            child: SegmentedButton<String>(
              segments: [
                ButtonSegment(
                  value: 'mine',
                  icon: const Icon(Icons.person),
                  label: Text(l.tasks_mine),
                ),
                ButtonSegment(
                  value: 'team',
                  icon: const Icon(Icons.groups),
                  label: Text(l.tasks_team),
                ),
              ],
              selected: {if (_team) 'team' else 'mine'},
              onSelectionChanged: (s) =>
                  setState(() => _team = s.first == 'team'),
            ),
          ),
          CheckboxListTile(
            contentPadding: const EdgeInsets.symmetric(horizontal: 16),
            controlAffinity: ListTileControlAffinity.leading,
            value: _flaggedOnly,
            onChanged: (v) => setState(() => _flaggedOnly = v ?? false),
            title: Text(l.tasks_filter_flagged),
            secondary: const Icon(Icons.switch_account),
          ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () async {
                ref.invalidate(tasksListProvider(_team));
                try {
                  await ref.read(tasksListProvider(_team).future);
                } on Object {
                  // The list shows its own error state.
                }
              },
              child: list.when(
                loading: () =>
                    const SingleChildScrollView(child: SkeletonList()),
                error: (e, _) => LayoutBuilder(
                  builder: (context, c) => SingleChildScrollView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    child: SizedBox(
                      height: c.maxHeight,
                      child: failureFrom(e) is ForbiddenFailure
                          ? const ForbiddenView()
                          : ErrorView(
                              failure: failureFrom(e),
                              onRetry: () =>
                                  ref.invalidate(tasksListProvider(_team)),
                            ),
                    ),
                  ),
                ),
                data: (cached) => TasksList(
                  tasks: _flaggedOnly
                      ? [
                          for (final t in cached.value)
                            if (t.reassignFlagged) t,
                        ]
                      : cached.value,
                  fromCache: cached.fromCache,
                  updatedAt: cached.updatedAt,
                  now: now,
                  unsent: unsent,
                  busy: _busy,
                  onOpen: (t) => context.push(Routes.task(t.id)),
                  onAcknowledge: _ack,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Body of the tasks list (pumped directly in golden tests too).
class TasksList extends StatelessWidget {
  const TasksList({
    required this.tasks,
    required this.now,
    required this.onOpen,
    required this.onAcknowledge,
    this.unsent = const [],
    this.busy = const {},
    this.fromCache = false,
    this.updatedAt,
    super.key,
  });

  final List<AtolTask> tasks;
  final DateTime now;
  final List<OutboxEntry> unsent;
  final Set<String> busy;
  final bool fromCache;
  final DateTime? updatedAt;
  final void Function(AtolTask) onOpen;
  final void Function(AtolTask) onAcknowledge;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    // Late first, then the soonest deadline.
    final sorted = [...tasks]
      ..sort((a, b) {
        final la = a.isOverdueAt(now) ? 0 : 1;
        final lb = b.isOverdueAt(now) ? 0 : 1;
        if (la != lb) return la - lb;
        return (a.remainingAt(now) ?? 1 << 30).compareTo(
          b.remainingAt(now) ?? 1 << 30,
        );
      });
    final overdue = sorted.where((t) => t.isOverdueAt(now)).length;
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.all(16),
      children: [
        if (fromCache) LastUpdatedNote(updatedAt: updatedAt),
        if (sorted.isEmpty)
          SizedBox(
            height: 320,
            child: EmptyView(
              title: l.tasks_empty_title,
              body: l.tasks_empty_body,
              icon: Icons.task_alt,
            ),
          )
        else ...[
          if (overdue > 0)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Row(
                children: [
                  const Icon(
                    Icons.warning_amber_rounded,
                    color: Color(0xFFC62F2F),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      l.tasks_overdue_count(overdue),
                      style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        color: AtolColors.danger,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          for (final t in sorted)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Builder(
                builder: (context) {
                  final entry = unsent
                      .where((e) => TasksRepository.taskIdOf(e.path) == t.id)
                      .lastOrNull;
                  return TaskCard(
                    task: t,
                    now: now,
                    busy: busy.contains(t.id),
                    notSent: entry != null,
                    notSentFailed: entry?.status == OutboxStatus.failed,
                    onTap: () => onOpen(t),
                    onAcknowledge: () => onAcknowledge(t),
                  );
                },
              ),
            ),
        ],
      ],
    );
  }
}
