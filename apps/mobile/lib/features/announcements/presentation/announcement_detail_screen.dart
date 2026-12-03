import 'dart:async';

import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/cached_async_view.dart';
import 'package:atol_mobile/core/widgets/not_sent_chip.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/features/announcements/data/announcements_providers.dart';
import 'package:atol_mobile/features/announcements/domain/announcement.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// One announcement. Opening it sends the read receipt: at once when online,
/// through the outbox (with a "Not sent" chip) when offline.
class AnnouncementDetailScreen extends ConsumerStatefulWidget {
  const AnnouncementDetailScreen({required this.id, super.key});

  final String id;

  @override
  ConsumerState<AnnouncementDetailScreen> createState() =>
      _AnnouncementDetailScreenState();
}

class _AnnouncementDetailScreenState
    extends ConsumerState<AnnouncementDetailScreen> {
  bool _marked = false;

  Future<void> _markRead() async {
    if (_marked) return;
    _marked = true;
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final r = await ref
        .read(announcementsRepositoryProvider)
        .markRead(widget.id);
    if (!mounted) return;
    if (r.queued) {
      messenger.showSnackBar(SnackBar(content: Text(l.ann_mark_read_saved)));
    } else {
      ref.invalidate(announcementFeedProvider);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final detail = ref.watch(announcementDetailProvider(widget.id));
    final queued = ref.watch(readQueuedProvider).contains(widget.id);
    ref.listen(announcementDetailProvider(widget.id), (_, next) {
      final a = next.value?.value;
      if (a != null && !a.read && !_marked) unawaited(_markRead());
    });
    if (!_marked) {
      final a = detail.value?.value;
      if (a != null && !a.read) {
        WidgetsBinding.instance.addPostFrameCallback(
          (_) => unawaited(_markRead()),
        );
      }
    }
    return Scaffold(
      appBar: AtolAppBar(title: l.ann_detail_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child:
                detail.hasError && failureFrom(detail.error!) is NetworkFailure
                ? EmptyView(
                    title: l.err_network,
                    body: l.ann_not_saved_offline,
                    icon: Icons.cloud_off,
                  )
                : CachedAsyncView<Announcement>(
                    value: detail,
                    onRefresh: () async {
                      ref.invalidate(announcementDetailProvider(widget.id));
                      try {
                        await ref.read(
                          announcementDetailProvider(widget.id).future,
                        );
                      } on Object {
                        // The screen shows its own error state.
                      }
                    },
                    builder: (context, a) =>
                        AnnouncementBody(item: a, receiptQueued: queued),
                  ),
          ),
        ],
      ),
    );
  }
}

class AnnouncementBody extends StatelessWidget {
  const AnnouncementBody({
    required this.item,
    this.receiptQueued = false,
    super.key,
  });

  final Announcement item;
  final bool receiptQueued;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final at = item.publishedAt;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(item.title, style: t.headlineSmall),
        if (at != null)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Text(
              '${AtolDates.date(at)} ${AtolDates.timeOf(context, at)}',
              style: t.bodySmall?.copyWith(color: AtolColors.textSecondary),
            ),
          ),
        if (receiptQueued)
          const Padding(
            padding: EdgeInsets.only(top: 8),
            child: Align(
              alignment: AlignmentDirectional.centerStart,
              child: NotSentChip(),
            ),
          ),
        const SizedBox(height: 16),
        Text(item.body ?? '', style: t.bodyLarge?.copyWith(height: 1.5)),
        if (item.hasAttachment) ...[
          const SizedBox(height: 16),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Icon(Icons.attach_file, color: AtolColors.neutral),
              const SizedBox(width: 8),
              Expanded(child: Text(l.ann_attachment_note, style: t.bodyMedium)),
            ],
          ),
        ],
      ],
    );
  }
}
