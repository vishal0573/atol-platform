import 'dart:async';

import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/info_row.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/features/approvals/data/approvals_providers.dart';
import 'package:atol_mobile/features/approvals/domain/approval_models.dart';
import 'package:atol_mobile/features/approvals/presentation/approval_widgets.dart';
import 'package:atol_mobile/features/quotes/presentation/quote_form_widgets.dart';
import 'package:atol_mobile/features/requirements/presentation/requirement_widgets.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Minimum length of a rejection reason (design: reason of 5+ characters).
const minReasonLength = 5;

/// Approval detail (M-APR-02) with the confirm (M-APR-03) and reject-reason
/// dialogs. One job: decide. Needs a connection; nothing is queued.
class ApprovalDetailScreen extends ConsumerStatefulWidget {
  const ApprovalDetailScreen({required this.approval, super.key});

  final PendingApproval approval;

  @override
  ConsumerState<ApprovalDetailScreen> createState() => _State();
}

class _State extends ConsumerState<ApprovalDetailScreen> {
  bool _busy = false;
  String? _error;

  Future<void> _decide({required bool approve}) async {
    if (_busy) return;
    final l = AppLocalizations.of(context);
    final a = widget.approval;
    String? reason;
    if (approve) {
      final ok = await showDialog<bool>(
        context: context,
        builder: (_) => _ConfirmDialog(approval: a),
      );
      if (ok != true || !mounted) return;
    } else {
      reason = await showDialog<String>(
        context: context,
        builder: (_) => _RejectDialog(required: a.reasonRequiredOnReject),
      );
      if (reason == null || !mounted) return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    final repo = ref.read(approvalsRepositoryProvider);
    final nav = Navigator.of(context);
    final messenger = ScaffoldMessenger.of(context);
    try {
      if (approve) {
        await repo.approve(a);
      } else {
        await repo.reject(a, reason!);
      }
      ref.invalidate(pendingApprovalsProvider);
      messenger.showSnackBar(
        SnackBar(content: Text(approve ? l.apr_approved : l.apr_rejected)),
      );
      if (mounted) unawaited(nav.maybePop());
    } on Failure catch (f) {
      if (!mounted) return;
      // A request somebody else already decided is gone from the queue.
      if (f.code == 'INVALID_STATE_TRANSITION') {
        ref.invalidate(pendingApprovalsProvider);
      }
      setState(
        () => _error = f is NetworkFailure
            ? l.apr_needs_connection
            : failureMessage(l, f),
      );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final a = widget.approval;
    return Scaffold(
      appBar: AtolAppBar(title: l.apr_detail_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
              children: [
                Align(
                  alignment: Alignment.centerLeft,
                  child: ApprovalTypeChip(approval: a),
                ),
                const SizedBox(height: 12),
                Text(a.title, style: t.headlineSmall),
                const SizedBox(height: 8),
                if (a.requestedByName != null)
                  InfoRow(
                    icon: Icons.person_outline,
                    label: l.apr_requested_by_label,
                    value: a.requestedByName!,
                  ),
                InfoRow(
                  icon: Icons.schedule,
                  label: l.apr_requested_on,
                  value:
                      '${dateTimeText(context, a.requestedAt)} '
                      '(${approvalAgeLabel(l, a, DateTime.now())})',
                ),
                if (a.requestedDeadlineAt != null)
                  InfoRow(
                    icon: Icons.update,
                    label: l.apr_new_deadline_label,
                    value: dateTimeText(context, a.requestedDeadlineAt!),
                  ),
                if (a.variancePct != null)
                  InfoRow(
                    icon: Icons.trending_up,
                    label: l.apr_variance_label,
                    value: l.apr_variance_value(
                      a.variancePct!.toStringAsFixed(1),
                    ),
                  ),
                if (a.isChangeRequest)
                  InfoRow(
                    icon: Icons.tune,
                    label: l.apr_change_what,
                    value: changeKindLabel(l, a.subtype),
                  ),
                if (a.isChangeRequest && changeOpLabel(l, a.op) != null)
                  InfoRow(
                    icon: Icons.build_outlined,
                    label: l.apr_change_operation,
                    value: changeOpLabel(l, a.op)!,
                  ),
                if (a.note != null)
                  InfoRow(
                    icon: Icons.notes,
                    label: a.isChangeRequest
                        ? l.apr_change_reason
                        : l.apr_note_label,
                    value: a.note!,
                  ),
                if (a.isChangeRequest) ...[
                  const SizedBox(height: 8),
                  Text(l.apr_change_diff_title, style: t.titleMedium),
                  const SizedBox(height: 8),
                  ChangeDiffView(changes: a.changes),
                  if (a.stale != null)
                    InlineNotice(
                      text: a.stale == 'NO_CHANGE'
                          ? l.apr_stale_no_change
                          : l.apr_stale_other,
                      icon: Icons.warning_amber_rounded,
                      warning: true,
                    ),
                ],
                if (_error != null) ...[
                  const SizedBox(height: 12),
                  Semantics(
                    liveRegion: true,
                    child: Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: AtolColors.dangerTint,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: AtolColors.danger),
                      ),
                      child: Row(
                        children: [
                          const Icon(
                            Icons.error_outline,
                            color: AtolColors.danger,
                          ),
                          const SizedBox(width: 8),
                          Expanded(child: Text(_error!)),
                        ],
                      ),
                    ),
                  ),
                ],
                const SizedBox(height: 24),
                BigButton(
                  label: l.apr_approve,
                  icon: Icons.check_circle_outline,
                  loading: _busy,
                  onPressed: a.canApprove ? () => _decide(approve: true) : null,
                ),
                const SizedBox(height: 12),
                BigButton(
                  label: l.apr_reject,
                  icon: Icons.cancel_outlined,
                  outlined: true,
                  onPressed: _busy ? null : () => _decide(approve: false),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// M-APR-03: restates what is being approved before the decision is sent.
class _ConfirmDialog extends StatelessWidget {
  const _ConfirmDialog({required this.approval});

  final PendingApproval approval;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return AlertDialog(
      icon: const Icon(Icons.check_circle_outline, color: AtolColors.success),
      title: Text(l.apr_confirm_title),
      content: Text(
        l.apr_confirm_body(approvalTypeLabel(l, approval), approval.title),
      ),
      actions: [
        TextButton(
          style: TextButton.styleFrom(minimumSize: const Size(64, 48)),
          onPressed: () => Navigator.pop(context, false),
          child: Text(l.common_cancel),
        ),
        FilledButton(
          style: FilledButton.styleFrom(minimumSize: const Size(64, 48)),
          onPressed: () => Navigator.pop(context, true),
          child: Text(l.apr_confirm_yes),
        ),
      ],
    );
  }
}

class _RejectDialog extends StatefulWidget {
  const _RejectDialog({required this.required});

  final bool required;

  @override
  State<_RejectDialog> createState() => _RejectDialogState();
}

class _RejectDialogState extends State<_RejectDialog> {
  final _reason = TextEditingController();
  String? _error;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  void _send() {
    final l = AppLocalizations.of(context);
    final text = _reason.text.trim();
    if (widget.required && text.length < minReasonLength) {
      setState(() => _error = l.apr_reason_required);
      return;
    }
    Navigator.pop(context, text);
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return AlertDialog(
      icon: const Icon(Icons.cancel_outlined, color: AtolColors.danger),
      title: Text(l.apr_reject_title),
      content: TextField(
        key: const Key('rejectReason'),
        controller: _reason,
        maxLength: 300,
        maxLines: 3,
        autofocus: true,
        decoration: InputDecoration(
          labelText: l.apr_reason_label,
          errorText: _error,
        ),
      ),
      actions: [
        TextButton(
          style: TextButton.styleFrom(minimumSize: const Size(64, 48)),
          onPressed: () => Navigator.pop(context),
          child: Text(l.common_cancel),
        ),
        FilledButton(
          style: FilledButton.styleFrom(
            minimumSize: const Size(64, 48),
            backgroundColor: AtolColors.danger,
          ),
          onPressed: _send,
          child: Text(l.apr_reject),
        ),
      ],
    );
  }
}
