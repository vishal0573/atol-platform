import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/last_updated_note.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/skeleton_list.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/features/notifications/data/notifications_providers.dart';
import 'package:atol_mobile/features/notifications/domain/app_notification.dart';
import 'package:atol_mobile/features/notifications/domain/notification_router.dart';
import 'package:atol_mobile/features/requirements/presentation/requirement_detail_screen.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Notification inbox (ATOL-431): newest first, unread marked, tap to open
/// the target screen, "mark all read", and a one-tap "Got it" for alerts
/// that need an acknowledgement.
class NotificationsScreen extends ConsumerStatefulWidget {
  const NotificationsScreen({super.key});

  @override
  ConsumerState<NotificationsScreen> createState() =>
      _NotificationsScreenState();
}

class _NotificationsScreenState extends ConsumerState<NotificationsScreen> {
  /// Rows opened or acknowledged on this screen, shown as read at once.
  final _readIds = <String>{};
  final _ackedIds = <String>{};
  final _busy = <String>{};
  bool _allRead = false;

  void _refreshBell() => ref
    ..invalidate(unreadCountProvider)
    ..invalidate(notificationsProvider);

  Future<void> _open(AppNotification n) async {
    final flavor = ref.read(flavorConfigProvider).flavor;
    final path = NotificationRouter.pathForInbox(n, flavor);
    if (n.unread && !_readIds.contains(n.id)) {
      setState(() => _readIds.add(n.id));
      try {
        await ref.read(notificationsRepositoryProvider).markRead(n.id);
        ref.invalidate(unreadCountProvider);
      } on Object {
        // Offline: it stays unread on the server and shows again later.
      }
    }
    if (path != null && mounted) await context.push(path);
  }

  Future<void> _ack(AppNotification n) async {
    if (_busy.contains(n.id)) return;
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy.add(n.id));
    try {
      final r = await ref
          .read(notificationsRepositoryProvider)
          .acknowledge(n.id);
      if (!mounted) return;
      if (!r.rejected) {
        setState(() {
          _ackedIds.add(n.id);
          _readIds.add(n.id);
        });
      }
      messenger.showSnackBar(
        SnackBar(
          content: Text(
            r.sent
                ? l.notif_acknowledged
                : r.queued
                ? l.outbox_saved_will_send
                : rejectionMessage(l, r.code),
          ),
        ),
      );
      ref.invalidate(unreadCountProvider);
    } finally {
      if (mounted) setState(() => _busy.remove(n.id));
    }
  }

  Future<void> _markAll() async {
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    try {
      await ref.read(notificationsRepositoryProvider).markAllRead();
      if (!mounted) return;
      setState(() => _allRead = true);
      _refreshBell();
    } on Object catch (e) {
      messenger.showSnackBar(
        SnackBar(content: Text(failureMessage(l, failureFrom(e)))),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final list = ref.watch(notificationsProvider);
    return Scaffold(
      appBar: AtolAppBar(
        title: l.notif_title,
        actions: [
          IconButton(
            tooltip: l.notif_mark_all_read,
            icon: const Icon(Icons.done_all),
            onPressed: _markAll,
          ),
        ],
      ),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () async {
                setState(() {
                  _allRead = false;
                  _readIds.clear();
                  _ackedIds.clear();
                });
                _refreshBell();
                try {
                  await ref.read(notificationsProvider.future);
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
                                  ref.invalidate(notificationsProvider),
                            ),
                    ),
                  ),
                ),
                data: (cached) => NotificationList(
                  items: cached.value,
                  fromCache: cached.fromCache,
                  updatedAt: cached.updatedAt,
                  readIds: _allRead
                      ? {for (final n in cached.value) n.id}
                      : _readIds,
                  ackedIds: _ackedIds,
                  busy: _busy,
                  onOpen: _open,
                  onAck: _ack,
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
class NotificationList extends StatelessWidget {
  const NotificationList({
    required this.items,
    required this.onOpen,
    required this.onAck,
    this.readIds = const {},
    this.ackedIds = const {},
    this.busy = const {},
    this.fromCache = false,
    this.updatedAt,
    super.key,
  });

  final List<AppNotification> items;
  final Set<String> readIds;
  final Set<String> ackedIds;
  final Set<String> busy;
  final bool fromCache;
  final DateTime? updatedAt;
  final void Function(AppNotification) onOpen;
  final void Function(AppNotification) onAck;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.all(16),
      children: [
        if (fromCache) LastUpdatedNote(updatedAt: updatedAt),
        if (items.isEmpty)
          SizedBox(
            height: 320,
            child: EmptyView(
              title: l.notif_empty_title,
              body: l.notif_empty_body,
              icon: Icons.notifications_none,
            ),
          )
        else
          for (final n in items)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: NotificationCard(
                n: n,
                unread: n.unread && !readIds.contains(n.id),
                needsAck: n.needsAck && !ackedIds.contains(n.id),
                busy: busy.contains(n.id),
                onTap: () => onOpen(n),
                onAck: () => onAck(n),
              ),
            ),
      ],
    );
  }
}

class NotificationCard extends StatelessWidget {
  const NotificationCard({
    required this.n,
    required this.unread,
    required this.needsAck,
    required this.busy,
    required this.onTap,
    required this.onAck,
    super.key,
  });

  final AppNotification n;
  final bool unread;
  final bool needsAck;
  final bool busy;
  final VoidCallback onTap;
  final VoidCallback onAck;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final critical = n.severity == 'CRITICAL';
    final warn = n.severity == 'WARN';
    final color = critical
        ? AtolColors.danger
        : warn
        ? AtolColors.warningText
        : AtolColors.blue;
    final icon = critical
        ? Icons.error
        : warn
        ? Icons.warning_amber_rounded
        : Icons.info_outline;
    final body = notificationBody(l, n);
    final title = notificationTitle(l, n);
    return Card(
      color: unread ? AtolColors.blue50 : null,
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(12),
        side: BorderSide(
          color: critical ? AtolColors.danger : AtolColors.border,
          width: critical ? 2 : 1,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          InkWell(
            onTap: onTap,
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 48),
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Icon(icon, color: color, size: 28),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          if (unread)
                            Padding(
                              padding: const EdgeInsets.only(bottom: 4),
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  const Icon(
                                    Icons.circle,
                                    size: 10,
                                    color: AtolColors.blue,
                                  ),
                                  const SizedBox(width: 6),
                                  Text(
                                    l.notif_new,
                                    style: t.labelMedium?.copyWith(
                                      color: AtolColors.blueDark,
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          Text(
                            title,
                            style: t.titleMedium?.copyWith(
                              fontWeight: unread ? FontWeight.w700 : null,
                            ),
                          ),
                          if (body != null)
                            Padding(
                              padding: const EdgeInsets.only(top: 4),
                              child: Text(body, style: t.bodyLarge),
                            ),
                          Padding(
                            padding: const EdgeInsets.only(top: 6),
                            child: Text(
                              '${AtolDates.date(n.createdAt)} ${AtolDates.timeOf(context, n.createdAt)}',
                              style: t.bodySmall?.copyWith(
                                color: AtolColors.textSecondary,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
          if (needsAck)
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
              child: FilledButton.icon(
                style: FilledButton.styleFrom(
                  minimumSize: const Size.fromHeight(56),
                ),
                onPressed: busy ? null : onAck,
                icon: const Icon(Icons.check_circle_outline),
                label: Text(l.notif_acknowledge),
              ),
            ),
        ],
      ),
    );
  }
}
