import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/skeleton_list.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/core/widgets/status_chip.dart';
import 'package:atol_mobile/features/auth/domain/validators.dart';
import 'package:atol_mobile/features/whatsapp/data/wa_providers.dart';
import 'package:atol_mobile/features/whatsapp/domain/wa_models.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// True when the API says the WhatsApp provider is not set up yet.
bool isWaNotConnected(Failure f) =>
    f.code == 'PROVIDER_UNAVAILABLE' ||
    f.code == 'PROVIDER_NOT_CONFIGURED' ||
    (f is ServerFailure && f.status == 503);

/// "WhatsApp is not connected yet" state: calm, no error colours.
class WaNotConnectedView extends StatelessWidget {
  const WaNotConnectedView({super.key});

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return EmptyView(
      title: l.wa_not_connected_title,
      body: l.wa_not_connected_body,
      icon: Icons.link_off,
    );
  }
}

/// WhatsApp conversations assigned to me (ATOL-428).
class WaConversationsScreen extends ConsumerWidget {
  const WaConversationsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final list = ref.watch(waConversationsProvider);
    return Scaffold(
      appBar: AtolAppBar(title: l.wa_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () async {
                ref.invalidate(waConversationsProvider);
                try {
                  await ref.read(waConversationsProvider.future);
                } on Object {
                  // The list shows its own error state.
                }
              },
              child: list.when(
                loading: () =>
                    const SingleChildScrollView(child: SkeletonList()),
                error: (e, _) {
                  final f = failureFrom(e);
                  return LayoutBuilder(
                    builder: (context, c) => SingleChildScrollView(
                      physics: const AlwaysScrollableScrollPhysics(),
                      child: SizedBox(
                        height: c.maxHeight,
                        child: f is ForbiddenFailure
                            ? const ForbiddenView()
                            : isWaNotConnected(f)
                            ? const WaNotConnectedView()
                            : ErrorView(
                                failure: f,
                                onRetry: () =>
                                    ref.invalidate(waConversationsProvider),
                              ),
                      ),
                    ),
                  );
                },
                data: (items) => WaConversationList(
                  items: items,
                  onOpen: (c) => context.push(Routes.waThread(c.id)),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// List body (also pumped directly in golden tests).
class WaConversationList extends StatelessWidget {
  const WaConversationList({
    required this.items,
    required this.onOpen,
    super.key,
  });

  final List<WaConversation> items;
  final void Function(WaConversation) onOpen;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.all(16),
      children: [
        if (items.isEmpty)
          SizedBox(
            height: 320,
            child: EmptyView(
              title: l.wa_empty_title,
              body: l.wa_empty_body,
              icon: Icons.forum_outlined,
            ),
          )
        else
          for (final c in items)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: WaConversationCard(conv: c, onTap: () => onOpen(c)),
            ),
      ],
    );
  }
}

String waDisplayName(AppLocalizations l, WaConversation c) =>
    c.firm ?? c.name ?? formatMobile(c.contactPhone);

class WaConversationCard extends StatelessWidget {
  const WaConversationCard({
    required this.conv,
    required this.onTap,
    super.key,
  });

  final WaConversation conv;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final unread = conv.unreadCount > 0;
    final preview =
        conv.lastMessageBody ??
        (conv.lastMessageType == null ? '' : l.wa_media_message);
    return Card(
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(
          color: conv.replyOverdue ? AtolColors.danger : AtolColors.border,
          width: conv.replyOverdue ? 2 : 1,
        ),
      ),
      child: InkWell(
        onTap: onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 48),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Text(
                        waDisplayName(l, conv),
                        style: t.titleMedium?.copyWith(
                          fontWeight: unread ? FontWeight.w700 : null,
                        ),
                      ),
                    ),
                    if (unread) ...[
                      const SizedBox(width: 8),
                      Semantics(
                        label: l.wa_unread(conv.unreadCount),
                        excludeSemantics: true,
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 4,
                          ),
                          decoration: BoxDecoration(
                            color: AtolColors.blue,
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(
                                Icons.mark_chat_unread,
                                size: 16,
                                color: Colors.white,
                              ),
                              const SizedBox(width: 4),
                              Text(
                                '${conv.unreadCount}',
                                style: t.labelMedium?.copyWith(
                                  color: Colors.white,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ],
                ),
                if (conv.firm != null && conv.name != null)
                  Text(
                    conv.name!,
                    style: t.bodyMedium?.copyWith(
                      color: AtolColors.textSecondary,
                    ),
                  ),
                if (!conv.isKnown)
                  Text(
                    l.wa_unknown_contact,
                    style: t.bodyMedium?.copyWith(
                      color: AtolColors.textSecondary,
                    ),
                  ),
                if (preview.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 4),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(
                          conv.lastMessageIncoming
                              ? Icons.call_received
                              : Icons.call_made,
                          size: 18,
                          color: AtolColors.neutral,
                        ),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Text(preview, style: t.bodyLarge),
                        ),
                      ],
                    ),
                  ),
                if (conv.lastMessageAt != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 4),
                    child: Text(
                      '${AtolDates.date(conv.lastMessageAt!)} ${AtolDates.timeOf(context, conv.lastMessageAt!)}',
                      style: t.bodySmall?.copyWith(
                        color: AtolColors.textSecondary,
                      ),
                    ),
                  ),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    StatusChip(
                      entity: 'whatsapp_conversation',
                      status: conv.status,
                    ),
                    if (conv.replyOverdue)
                      const StatusChip(
                        entity: 'task_timer_chip',
                        status: 'overdue',
                      ),
                    _WindowChip(open: conv.windowOpen),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _WindowChip extends StatelessWidget {
  const _WindowChip({required this.open});

  final bool open;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final color = open ? AtolColors.success : AtolColors.warningText;
    final tint = open ? AtolColors.successTint : AtolColors.warningTint;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
      decoration: BoxDecoration(
        color: tint,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: color),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(
            open ? Icons.lock_open : Icons.lock_clock,
            size: 18,
            color: color,
          ),
          const SizedBox(width: 6),
          Flexible(
            child: Text(
              open ? l.wa_window_open : l.wa_window_closed_chip,
              style: Theme.of(
                context,
              ).textTheme.labelMedium?.copyWith(color: color),
            ),
          ),
        ],
      ),
    );
  }
}
