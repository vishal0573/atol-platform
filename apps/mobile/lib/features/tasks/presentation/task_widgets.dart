import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/not_sent_chip.dart';
import 'package:atol_mobile/core/widgets/status_chip.dart';
import 'package:atol_mobile/features/tasks/domain/task_models.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';

/// "2 h 15 min", "45 min", "1 day 3 h" in the active language.
String durationText(AppLocalizations l, int seconds) {
  final s = seconds.abs();
  final days = s ~/ 86400;
  final hours = (s % 86400) ~/ 3600;
  final mins = (s % 3600) ~/ 60;
  if (days > 0) return l.task_dur_dh(days, hours);
  if (hours > 0) return l.task_dur_hm(hours, mins);
  if (mins > 0) return l.task_dur_m(mins);
  return l.task_dur_lt1;
}

String taskTypeLabel(AppLocalizations l, String type) => switch (type) {
  'BRANCH_ACK' => l.task_type_branch_ack,
  'QUOTE_COLLECTION' => l.task_type_quote_collection,
  'RATE_TO_CLIENT' => l.task_type_rate_to_client,
  'PLACEMENT_CONFIRM' => l.task_type_placement_confirm,
  'EMAIL_REPLY' => l.task_type_email_reply,
  'WA_REPLY' => l.task_type_wa_reply,
  'PROMISE_FOLLOWUP' => l.task_type_promise_followup,
  'APPROVAL' => l.task_type_approval,
  _ => l.task_type_general,
};

String escalationReasonLabel(AppLocalizations l, String reason) =>
    switch (reason) {
      'ACK_OVERDUE' => l.task_reason_ack_overdue,
      'QUOTE_OVERDUE' => l.task_reason_quote_overdue,
      'RATE_NOT_UPDATED' => l.task_reason_rate_not_updated,
      'CONFIRM_OVERDUE' => l.task_reason_confirm_overdue,
      'EMAIL_SLA' => l.task_reason_email_sla,
      'FAILED_PLACEMENT' => l.task_reason_failed_placement,
      _ => l.task_reason_manual,
    };

/// Countdown line: icon + text + colour. Late tasks read "Late by ...".
class TaskCountdown extends StatelessWidget {
  const TaskCountdown({required this.task, required this.now, super.key});

  final AtolTask task;
  final DateTime now;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final r = task.remainingAt(now);
    if (r == null) return const SizedBox.shrink();
    final late = task.isOverdueAt(now);
    final soon = !late && r < 1800;
    final color = late
        ? AtolColors.danger
        : soon
        ? AtolColors.warningText
        : AtolColors.textSecondary;
    final icon = late
        ? Icons.warning_amber_rounded
        : soon
        ? Icons.hourglass_bottom
        : Icons.timer_outlined;
    final text = late
        ? l.task_late_by(durationText(l, r < 0 ? r : 0))
        : l.task_left(durationText(l, r));
    return Semantics(
      container: true,
      liveRegion: late,
      label: text,
      excludeSemantics: true,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 24, color: color),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              text,
              style: Theme.of(context).textTheme.titleMedium?.copyWith(
                color: color,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Chips: task status, timer state, escalation level, "not sent".
class TaskChips extends StatelessWidget {
  const TaskChips({
    required this.task,
    required this.now,
    this.notSent = false,
    this.notSentFailed = false,
    super.key,
  });

  final AtolTask task;
  final DateTime now;
  final bool notSent;
  final bool notSentFailed;

  @override
  Widget build(BuildContext context) {
    final r = task.remainingAt(now);
    final timer = !task.isRunning || r == null
        ? null
        : task.isOverdueAt(now)
        ? 'overdue'
        : r < 1800
        ? 'due_soon'
        : 'on_track';
    return Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        StatusChip(entity: 'task', status: task.status),
        if (timer != null) StatusChip(entity: 'task_timer_chip', status: timer),
        if (task.escalationLevel > 0)
          StatusChip(
            entity: 'escalation_level',
            status: 'l${task.escalationLevel.clamp(0, 4)}',
          ),
        if (task.reassignFlagged)
          const StatusChip(
            entity: 'task_flag',
            status: 'needs_reassignment',
          ),
        if (notSent) NotSentChip(failed: notSentFailed),
      ],
    );
  }
}

/// One task in the list. Overdue ones get a red border and a warning icon.
class TaskCard extends StatelessWidget {
  const TaskCard({
    required this.task,
    required this.now,
    required this.onTap,
    this.onAcknowledge,
    this.busy = false,
    this.notSent = false,
    this.notSentFailed = false,
    super.key,
  });

  final AtolTask task;
  final DateTime now;
  final VoidCallback onTap;
  final VoidCallback? onAcknowledge;
  final bool busy;
  final bool notSent;
  final bool notSentFailed;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final late = task.isOverdueAt(now);
    final showAck = task.needsAck && task.canAcknowledge && !notSent;
    return Card(
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(
          color: late ? AtolColors.danger : AtolColors.border,
          width: late ? 2 : 1,
        ),
      ),
      color: late ? AtolColors.dangerTint : null,
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          InkWell(
            onTap: onTap,
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 48),
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(taskTypeLabel(l, task.type), style: t.titleMedium),
                    if (task.requirementNumber != null)
                      Text(
                        task.requirementNumber!,
                        style: t.bodyMedium?.copyWith(
                          color: AtolColors.textSecondary,
                        ),
                      ),
                    if (task.assigneeName != null)
                      Text(
                        l.task_assigned_to(task.assigneeName!),
                        style: t.bodyMedium?.copyWith(
                          color: AtolColors.textSecondary,
                        ),
                      ),
                    const SizedBox(height: 8),
                    TaskCountdown(task: task, now: now),
                    const SizedBox(height: 12),
                    TaskChips(
                      task: task,
                      now: now,
                      notSent: notSent,
                      notSentFailed: notSentFailed,
                    ),
                  ],
                ),
              ),
            ),
          ),
          if (showAck)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
              child: BigButton(
                label: l.task_acknowledge,
                icon: Icons.check_circle_outline,
                loading: busy,
                onPressed: onAcknowledge,
              ),
            ),
        ],
      ),
    );
  }
}
