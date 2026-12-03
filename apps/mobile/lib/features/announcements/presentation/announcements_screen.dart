import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/cached_async_view.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/features/announcements/data/announcements_providers.dart';
import 'package:atol_mobile/features/announcements/domain/announcement.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Announcements from ATOL (P-ANN-01, T-ANN-01, M-ANN-01 reading side), the
/// same screen in all three apps. The text is already in the user's language.
class AnnouncementsScreen extends ConsumerWidget {
  const AnnouncementsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final queued = ref.watch(readQueuedProvider);
    return Scaffold(
      appBar: AtolAppBar(title: l.ann_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: CachedAsyncView<AnnouncementFeed>(
              value: ref.watch(announcementFeedProvider),
              onRefresh: () async {
                ref.invalidate(announcementFeedProvider);
                try {
                  await ref.read(announcementFeedProvider.future);
                } on Object {
                  // The screen shows its own error state.
                }
              },
              builder: (context, feed) {
                if (feed.items.isEmpty) {
                  return SizedBox(
                    height: 420,
                    child: EmptyView(
                      title: l.ann_empty_title,
                      body: l.ann_empty_body,
                      icon: Icons.campaign_outlined,
                    ),
                  );
                }
                return Column(
                  children: [
                    for (final a in feed.items)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: AnnouncementCard(
                          item: a,
                          read: a.read || queued.contains(a.id),
                          onTap: () => context.push(Routes.announcement(a.id)),
                        ),
                      ),
                  ],
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}

class AnnouncementCard extends StatelessWidget {
  const AnnouncementCard({
    required this.item,
    required this.read,
    required this.onTap,
    super.key,
  });

  final Announcement item;
  final bool read;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final at = item.publishedAt;
    final when = at == null
        ? null
        : '${AtolDates.date(at)} ${AtolDates.timeOf(context, at)}';
    return Card(
      margin: EdgeInsets.zero,
      clipBehavior: Clip.antiAlias,
      child: Semantics(
        button: true,
        label:
            '${read ? l.ann_read : l.ann_new}. ${item.title}'
            '${when == null ? '' : '. $when'}',
        excludeSemantics: true,
        child: InkWell(
          onTap: onTap,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 72),
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(
                    read ? Icons.drafts_outlined : Icons.mark_email_unread,
                    size: 32,
                    color: read ? AtolColors.neutral : AtolColors.blue,
                  ),
                  const SizedBox(width: 16),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          item.title,
                          style: t.titleMedium?.copyWith(
                            fontWeight: read
                                ? FontWeight.w500
                                : FontWeight.w700,
                          ),
                        ),
                        if (when != null)
                          Text(
                            when,
                            style: t.bodySmall?.copyWith(
                              color: AtolColors.textSecondary,
                            ),
                          ),
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: [
                            _Tag(
                              icon: read
                                  ? Icons.check_circle_outline
                                  : Icons.fiber_new,
                              text: read ? l.ann_read : l.ann_new,
                              color: read
                                  ? AtolColors.neutral
                                  : AtolColors.blueDark,
                              tint: read
                                  ? AtolColors.neutralTint
                                  : AtolColors.blue50,
                            ),
                            if (item.requireRead && !read)
                              _Tag(
                                icon: Icons.priority_high,
                                text: l.ann_must_read,
                                color: AtolColors.warningText,
                                tint: AtolColors.warningTint,
                              ),
                            if (item.hasAttachment)
                              _Tag(
                                icon: Icons.attach_file,
                                text: l.ann_has_attachment,
                                color: AtolColors.neutral,
                                tint: AtolColors.neutralTint,
                              ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  const Icon(Icons.chevron_right),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _Tag extends StatelessWidget {
  const _Tag({
    required this.icon,
    required this.text,
    required this.color,
    required this.tint,
  });

  final IconData icon;
  final String text;
  final Color color;
  final Color tint;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
    decoration: BoxDecoration(
      color: tint,
      borderRadius: BorderRadius.circular(999),
      border: Border.all(color: color),
    ),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 18, color: color),
        const SizedBox(width: 6),
        Flexible(
          child: Text(
            text,
            style: Theme.of(
              context,
            ).textTheme.labelMedium?.copyWith(color: color),
          ),
        ),
      ],
    ),
  );
}
