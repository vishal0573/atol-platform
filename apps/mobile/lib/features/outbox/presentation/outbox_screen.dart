import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/db/outbox_policy.dart';
import 'package:atol_mobile/core/errors/error_messages.g.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/theme/status_style.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/features/email/presentation/email_widgets.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

String outboxKindLabel(AppLocalizations l, OutboxEntry e) =>
    switch (outboxKindOf(e.method, e.path)) {
      OutboxKind.quote => l.outbox_kind_quote,
      OutboxKind.quoteChange => l.outbox_kind_quote_change,
      OutboxKind.quoteWithdraw => l.outbox_kind_quote_withdraw,
      OutboxKind.quoteDecline => l.outbox_kind_quote_decline,
      OutboxKind.taskAck => l.outbox_kind_task_ack,
      OutboxKind.taskEscalate => l.outbox_kind_task_escalate,
      OutboxKind.fleetStatus => l.outbox_kind_fleet,
      OutboxKind.vehicleAvailability => l.outbox_kind_availability,
      OutboxKind.vehicleAdd => l.outbox_kind_vehicle_add,
      OutboxKind.waReply => l.outbox_kind_wa_reply,
      OutboxKind.enquiry => l.outbox_kind_enquiry,
      OutboxKind.language => l.outbox_kind_language,
      OutboxKind.announcementRead => l.outbox_kind_announcement_read,
      OutboxKind.other => l.outbox_kind_other,
    };

/// What happened to an unsent entry, in words.
({String title, String? detail}) outboxReason(
  AppLocalizations l,
  OutboxEntry e,
) {
  final code = e.lastError;
  if (e.status == OutboxStatus.failed) {
    if (isConflictCode(code)) {
      return (
        title: l.outbox_conflict_title,
        detail: errorMessageForCode(l, code!),
      );
    }
    final msg = code == null ? null : errorMessageForCode(l, code);
    return (
      title: l.outbox_failed_title,
      detail: msg ?? l.outbox_failed_generic,
    );
  }
  return (
    title: l.outbox_waiting_title,
    detail: code == 'NETWORK' ? l.outbox_waiting_offline : null,
  );
}

/// Unsent items (M-SET-02): everything waiting or refused, with Send now,
/// Try again and Discard. A refused item whose situation changed (quote time
/// over, requirement closed) cannot be retried, only read and discarded.
class OutboxScreen extends ConsumerStatefulWidget {
  const OutboxScreen({super.key});

  @override
  ConsumerState<OutboxScreen> createState() => _OutboxScreenState();
}

class _OutboxScreenState extends ConsumerState<OutboxScreen> {
  bool _sending = false;

  Future<void> _sendNow() async {
    if (_sending) return;
    setState(() => _sending = true);
    try {
      await ref.read(outboxRepositoryProvider).flush(ref.read(dioProvider));
    } on Object {
      // Offline: the entries simply stay queued.
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<void> _retry(OutboxEntry e) async {
    await ref.read(outboxRepositoryProvider).retry(e.id);
    await _sendNow();
  }

  Future<void> _discard(OutboxEntry e) async {
    final l = AppLocalizations.of(context);
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l.outbox_discard_title),
        content: Text(l.outbox_discard_body),
        actions: [
          TextButton(
            style: TextButton.styleFrom(minimumSize: const Size(48, 48)),
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(l.common_cancel),
          ),
          FilledButton(
            style: FilledButton.styleFrom(minimumSize: const Size(48, 48)),
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(l.outbox_discard),
          ),
        ],
      ),
    );
    if (ok ?? false) {
      await ref.read(outboxRepositoryProvider).discard(e.id);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final unsent = ref.watch(unsentEntriesProvider);
    return Scaffold(
      appBar: AtolAppBar(title: l.outbox_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: unsent.when(
              loading: () => const Center(child: CircularProgressIndicator()),
              error: (_, _) => EmptyView(
                title: l.state_error_title,
                icon: Icons.error_outline,
              ),
              data: (items) => items.isEmpty
                  ? EmptyView(
                      title: l.outbox_empty_title,
                      body: l.outbox_empty_body,
                      icon: Icons.cloud_done_outlined,
                    )
                  : ListView(
                      padding: const EdgeInsets.all(16),
                      children: [
                        BigButton(
                          label: l.outbox_send_now,
                          icon: Icons.send,
                          loading: _sending,
                          onPressed: _sendNow,
                        ),
                        for (final e in items)
                          Padding(
                            padding: const EdgeInsets.only(top: 12),
                            child: _EntryCard(
                              entry: e,
                              onRetry: () => _retry(e),
                              onDiscard: () => _discard(e),
                            ),
                          ),
                      ],
                    ),
            ),
          ),
        ],
      ),
    );
  }
}

class _EntryCard extends StatelessWidget {
  const _EntryCard({
    required this.entry,
    required this.onRetry,
    required this.onDiscard,
  });

  final OutboxEntry entry;
  final VoidCallback onRetry;
  final VoidCallback onDiscard;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final failed = entry.status == OutboxStatus.failed;
    final conflict = failed && isConflictCode(entry.lastError);
    final reason = outboxReason(l, entry);
    final c = failed ? StatusColor.red : StatusColor.amber;
    return Card(
      margin: EdgeInsets.zero,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(outboxKindLabel(l, entry), style: t.titleMedium),
            const SizedBox(height: 4),
            Text(
              '${AtolDates.date(entry.createdAt)} ${AtolDates.timeOf(context, entry.createdAt)}',
              style: t.bodySmall,
            ),
            const SizedBox(height: 8),
            MiniChip(
              color: c,
              icon: failed
                  ? (conflict ? Icons.event_busy : Icons.error)
                  : Icons.cloud_off,
              text: reason.title,
            ),
            if (reason.detail != null)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Text(reason.detail!, style: t.bodyMedium),
              ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                if (failed && !conflict)
                  FilledButton.icon(
                    style: FilledButton.styleFrom(
                      minimumSize: const Size(48, 56),
                    ),
                    onPressed: onRetry,
                    icon: const Icon(Icons.refresh),
                    label: Text(l.common_retry),
                  ),
                OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(
                    minimumSize: const Size(48, 56),
                    foregroundColor: AtolColors.danger,
                  ),
                  onPressed: onDiscard,
                  icon: const Icon(Icons.delete_outline),
                  label: Text(l.outbox_discard),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
