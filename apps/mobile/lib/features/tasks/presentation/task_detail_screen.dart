import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/outbox_submitter.dart';
import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/launch/contact_launcher.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/info_row.dart';
import 'package:atol_mobile/core/widgets/last_updated_note.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/skeleton_list.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/core/widgets/status_chip.dart';
import 'package:atol_mobile/features/profile/application/me_providers.dart';
import 'package:atol_mobile/features/quotes/presentation/quote_form_widgets.dart';
import 'package:atol_mobile/features/requirements/presentation/requirement_detail_screen.dart';
import 'package:atol_mobile/features/requirements/presentation/requirement_widgets.dart';
import 'package:atol_mobile/features/tasks/data/tasks_providers.dart';
import 'package:atol_mobile/features/tasks/domain/task_models.dart';
import 'package:atol_mobile/features/tasks/presentation/reassign_dialog.dart';
import 'package:atol_mobile/features/tasks/presentation/task_widgets.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Task detail (ATOL-418): countdown, who and where, the escalation steps
/// that have fired, one-tap acknowledge and "need help". Opened from the
/// list or from a push (`{type: task, id}`).
class TaskDetailScreen extends ConsumerStatefulWidget {
  const TaskDetailScreen({required this.id, super.key});

  final String id;

  @override
  ConsumerState<TaskDetailScreen> createState() => _TaskDetailScreenState();
}

class _TaskDetailScreenState extends ConsumerState<TaskDetailScreen> {
  bool _busy = false;
  final _reason = TextEditingController();

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  void _toast(String text) =>
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));

  Future<void> _run(
    Future<SubmitResult> Function() call,
    String done,
  ) async {
    final l = AppLocalizations.of(context);
    setState(() => _busy = true);
    try {
      final r = await call();
      if (!mounted) return;
      _toast(
        r.sent
            ? done
            : r.queued
            ? l.outbox_saved_will_send
            : rejectionMessage(l, r.code),
      );
      ref
        ..invalidate(taskDetailProvider(widget.id))
        ..invalidate(tasksListProvider(false))
        ..invalidate(tasksListProvider(true));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _needHelp() async {
    final l = AppLocalizations.of(context);
    _reason.clear();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l.task_help_title),
        content: TextField(
          controller: _reason,
          maxLength: 500,
          maxLines: 3,
          autofocus: true,
          decoration: InputDecoration(labelText: l.task_help_reason),
        ),
        actions: [
          TextButton(
            style: TextButton.styleFrom(minimumSize: const Size(64, 48)),
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(l.common_cancel),
          ),
          TextButton(
            style: TextButton.styleFrom(minimumSize: const Size(64, 48)),
            onPressed: () => Navigator.pop(ctx, _reason.text.trim().isNotEmpty),
            child: Text(l.task_help_send),
          ),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    await _run(
      () => ref.read(tasksRepositoryProvider).needHelp(widget.id, _reason.text),
      l.task_help_sent,
    );
  }

  Future<void> _reassign() async {
    final l = AppLocalizations.of(context);
    final choice = await showDialog<ReassignChoice>(
      context: context,
      builder: (_) => const ReassignDialog(),
    );
    if (choice == null || !mounted) return;
    setState(() => _busy = true);
    try {
      await ref
          .read(tasksRepositoryProvider)
          .reassign(widget.id, choice.person.id, choice.reason);
      if (!mounted) return;
      _toast(l.task_reassigned(choice.person.name));
      ref
        ..invalidate(taskDetailProvider(widget.id))
        ..invalidate(tasksListProvider(false))
        ..invalidate(tasksListProvider(true));
    } on Failure catch (f) {
      if (mounted) {
        _toast(
          f is NetworkFailure
              ? l.task_reassign_needs_connection
              : failureMessage(l, f),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _call(String? mobile) async {
    final l = AppLocalizations.of(context);
    final uri = telUri(mobile);
    final ok =
        uri != null && await ref.read(externalLauncherProvider).open(uri);
    if (!ok && mounted) _toast(l.task_call_failed);
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final detail = ref.watch(taskDetailProvider(widget.id));
    final now = ref.watch(nowTickProvider).value ?? DateTime.now();
    final flavor = ref.watch(flavorConfigProvider).flavor;
    return Scaffold(
      appBar: AtolAppBar(title: l.task_detail_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: detail.when(
              loading: () => const SingleChildScrollView(child: SkeletonList()),
              error: (e, _) {
                final f = failureFrom(e);
                if (f is ForbiddenFailure) return const ForbiddenView();
                if (f.code == 'NOT_FOUND') {
                  return EmptyView(
                    title: l.err_not_found,
                    icon: Icons.search_off,
                  );
                }
                return ErrorView(
                  failure: f,
                  onRetry: () => ref.invalidate(taskDetailProvider(widget.id)),
                );
              },
              data: (cached) => RefreshIndicator(
                onRefresh: () async {
                  ref.invalidate(taskDetailProvider(widget.id));
                  try {
                    await ref.read(taskDetailProvider(widget.id).future);
                  } on Object {
                    // Error state is shown by the screen.
                  }
                },
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
                  children: [
                    if (cached.fromCache)
                      LastUpdatedNote(updatedAt: cached.updatedAt),
                    TaskDetailBody(
                      task: cached.value,
                      now: now,
                      busy: _busy,
                      management: flavor == Flavor.management,
                      onAcknowledge: () => _run(
                        () => ref
                            .read(tasksRepositoryProvider)
                            .acknowledge(widget.id),
                        l.task_acknowledged,
                      ),
                      onNeedHelp: _needHelp,
                      onReassign: _reassign,
                      onCall: () => _call(cached.value.assigneeMobile),
                      onHistory:
                          flavor == Flavor.management &&
                              (ref
                                      .watch(meProvider)
                                      .value
                                      ?.can(
                                        'audit.record_history',
                                      ) ??
                                  false)
                          ? () => context.push(
                              Routes.recordHistory('Task', widget.id),
                            )
                          : null,
                      onAckEscalation: (level) => _run(
                        () => ref
                            .read(tasksRepositoryProvider)
                            .acknowledgeEscalation(widget.id, level),
                        l.task_escalation_acknowledged,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Content of the task detail (also pumped directly in golden tests).
class TaskDetailBody extends StatelessWidget {
  const TaskDetailBody({
    required this.task,
    required this.now,
    required this.onAcknowledge,
    required this.onNeedHelp,
    required this.onAckEscalation,
    this.onReassign,
    this.onCall,
    this.onHistory,
    this.busy = false,
    this.management = false,
    super.key,
  });

  final AtolTask task;
  final DateTime now;
  final bool busy;
  final bool management;
  final VoidCallback onAcknowledge;
  final VoidCallback onNeedHelp;
  final void Function(int level) onAckEscalation;

  /// Management: hand the task to someone else, or call who has it.
  final VoidCallback? onReassign;
  final VoidCallback? onCall;

  /// Opens the change history; null hides the button (no permission).
  final VoidCallback? onHistory;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final late = task.isOverdueAt(now);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(taskTypeLabel(l, task.type), style: t.headlineSmall),
        if (task.requirementNumber != null)
          Text(
            task.requirementNumber!,
            style: t.titleMedium?.copyWith(color: AtolColors.textSecondary),
          ),
        const SizedBox(height: 12),
        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: late ? AtolColors.dangerTint : AtolColors.neutralTint,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(
              color: late ? AtolColors.danger : AtolColors.border,
              width: late ? 2 : 1,
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              TaskCountdown(task: task, now: now),
              if (task.dueAt != null) ...[
                const SizedBox(height: 4),
                Text(
                  l.task_due_at(dateTimeText(context, task.dueAt!)),
                  style: t.bodyMedium,
                ),
              ],
            ],
          ),
        ),
        const SizedBox(height: 12),
        TaskChips(task: task, now: now),
        if (task.reassignFlagged) ...[
          const SizedBox(height: 8),
          Text(
            l.task_flagged_note,
            style: t.bodyMedium?.copyWith(color: AtolColors.warningText),
          ),
        ],
        const SizedBox(height: 8),
        if (task.assigneeName != null)
          InfoRow(
            icon: Icons.person_outline,
            label: l.task_owner,
            value: task.assigneeName!,
          ),
        if (task.branchName != null)
          InfoRow(
            icon: Icons.apartment,
            label: l.task_branch,
            value: task.branchName!,
          ),
        const SizedBox(height: 8),
        if (task.needsAck && task.canAcknowledge)
          BigButton(
            label: l.task_acknowledge,
            icon: Icons.check_circle_outline,
            loading: busy,
            onPressed: onAcknowledge,
          ),
        if (management && task.assigneeMobile != null && onCall != null) ...[
          const SizedBox(height: 12),
          BigButton(
            label: l.task_call_owner,
            icon: Icons.call,
            outlined: true,
            onPressed: busy ? null : onCall,
          ),
        ],
        if (management && task.canReassign && onReassign != null) ...[
          const SizedBox(height: 12),
          BigButton(
            label: l.task_reassign,
            icon: Icons.swap_horiz,
            outlined: true,
            onPressed: busy ? null : onReassign,
          ),
        ],
        if (onHistory != null) ...[
          const SizedBox(height: 12),
          BigButton(
            label: l.hist_button,
            icon: Icons.history,
            outlined: true,
            onPressed: onHistory,
          ),
        ],
        if (task.canEscalate) ...[
          const SizedBox(height: 12),
          BigButton(
            label: l.task_need_help,
            icon: Icons.support_agent,
            outlined: true,
            onPressed: busy ? null : onNeedHelp,
          ),
        ],
        const SizedBox(height: 24),
        Text(l.task_escalation_steps, style: t.titleLarge),
        const SizedBox(height: 8),
        if (task.escalations.isEmpty)
          InlineNotice(
            text: l.task_no_escalation,
            icon: Icons.check_circle_outline,
            warning: true,
          )
        else
          for (final e in task.escalations)
            _EscalationStepCard(
              step: e,
              busy: busy,
              canAck: management && !e.acknowledged,
              onAck: () => onAckEscalation(e.level),
            ),
      ],
    );
  }
}

class _EscalationStepCard extends StatelessWidget {
  const _EscalationStepCard({
    required this.step,
    required this.busy,
    required this.canAck,
    required this.onAck,
  });

  final TaskEscalationStep step;
  final bool busy;
  final bool canAck;
  final VoidCallback onAck;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            StatusChip(
              entity: 'escalation_level',
              status: 'l${step.level.clamp(0, 4)}',
            ),
            const SizedBox(height: 8),
            Text(escalationReasonLabel(l, step.reason), style: t.titleMedium),
            if (step.targetName != null)
              Text(l.task_sent_to(step.targetName!), style: t.bodyMedium),
            if (step.firedAt != null)
              MetaLine(
                icon: Icons.notifications_active_outlined,
                text: l.task_fired_at(dateTimeText(context, step.firedAt!)),
              ),
            MetaLine(
              icon: step.acknowledged
                  ? Icons.check_circle
                  : Icons.hourglass_empty,
              text: step.acknowledged
                  ? l.task_step_acknowledged(
                      step.acknowledgedByName ?? '',
                    )
                  : l.task_step_waiting,
            ),
            if (canAck) ...[
              const SizedBox(height: 12),
              BigButton(
                label: l.task_escalation_ack,
                icon: Icons.check,
                loading: busy,
                onPressed: onAck,
              ),
            ],
          ],
        ),
      ),
    );
  }
}
