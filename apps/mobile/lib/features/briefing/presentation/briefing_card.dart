import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/widgets/last_updated_note.dart';
import 'package:atol_mobile/features/briefing/data/briefing_providers.dart';
import 'package:atol_mobile/features/briefing/domain/briefing.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:skeletonizer/skeletonizer.dart';

/// Where a briefing reference opens in the app, or null.
String? briefingPath(BriefingTarget t) => switch (t.type) {
  'EmailThread' => Routes.emailThread(t.id),
  'Task' => Routes.task(t.id),
  _ => null,
};

/// The daily briefing at the top of the management overview (ATOL-514).
/// Loads itself; when the person may not have a briefing it disappears, and
/// when AI or the network is unavailable it shows a calm note, never an
/// error screen (the figures below keep working).
class BriefingCard extends ConsumerWidget {
  const BriefingCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(briefingProvider);
    return async.when(
      loading: () => const _BriefingSkeleton(),
      error: (e, _) {
        final f = failureFrom(e);
        if (f is ForbiddenFailure) return const SizedBox.shrink();
        return _CalmCard(
          message: f is NetworkFailure
              ? AppLocalizations.of(context).briefing_offline
              : AppLocalizations.of(context).briefing_unavailable,
          onRetry: () => ref.invalidate(briefingProvider),
        );
      },
      data: (cached) => cached.value == null
          ? _CalmCard(
              message: AppLocalizations.of(context).briefing_not_ready,
              onRetry: () => ref.invalidate(briefingProvider),
            )
          : BriefingView(briefing: cached.value!, cached: cached),
    );
  }
}

class _BriefingSkeleton extends StatelessWidget {
  const _BriefingSkeleton();

  @override
  Widget build(BuildContext context) => Semantics(
    label: AppLocalizations.of(context).common_loading,
    child: const ExcludeSemantics(
      child: Skeletonizer(
        child: Card(
          margin: EdgeInsets.zero,
          child: Padding(
            padding: EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Today briefing title'),
                SizedBox(height: 8),
                Text('A short headline of the day goes here for everyone'),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}

class _CalmCard extends StatelessWidget {
  const _CalmCard({required this.message, this.onRetry});

  final String message;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Card(
      margin: EdgeInsets.zero,
      color: AtolColors.neutralTint,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Icon(Icons.wb_sunny_outlined, color: AtolColors.neutral),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    l.briefing_title,
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Semantics(
              liveRegion: true,
              child: Text(
                message,
                style: Theme.of(context).textTheme.bodyMedium,
              ),
            ),
            if (onRetry != null)
              TextButton.icon(
                style: TextButton.styleFrom(minimumSize: const Size(48, 48)),
                onPressed: onRetry,
                icon: const Icon(Icons.refresh),
                label: Text(l.common_retry),
              ),
          ],
        ),
      ),
    );
  }
}

/// A briefing: headline, first section, "read all" for the rest. Bullets that
/// name an email or task open it.
class BriefingView extends StatefulWidget {
  const BriefingView({required this.briefing, this.cached, super.key});

  final Briefing briefing;
  final Cached<Briefing?>? cached;

  @override
  State<BriefingView> createState() => _BriefingViewState();
}

class _BriefingViewState extends State<BriefingView> {
  bool _all = false;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final b = widget.briefing;
    final sections = _all ? b.sections : b.sections.take(1).toList();
    return Card(
      margin: EdgeInsets.zero,
      color: AtolColors.blue50,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Icon(Icons.wb_sunny_outlined, color: AtolColors.blue),
                const SizedBox(width: 12),
                Expanded(child: Text(l.briefing_title, style: t.titleMedium)),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              b.headline,
              style: t.titleLarge?.copyWith(fontWeight: FontWeight.w700),
            ),
            for (final s in sections) ...[
              const SizedBox(height: 12),
              Text(s.title, style: t.titleSmall),
              for (final bullet in s.bullets)
                _BulletRow(briefing: b, bullet: bullet),
            ],
            const SizedBox(height: 8),
            Row(
              children: [
                Icon(
                  b.fromAi ? Icons.auto_awesome : Icons.list_alt,
                  size: 18,
                  color: AtolColors.neutral,
                ),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    b.fromAi ? l.briefing_source_ai : l.briefing_source_plain,
                    style: t.bodySmall,
                  ),
                ),
              ],
            ),
            if (widget.cached?.fromCache ?? false)
              Transform.translate(
                offset: const Offset(-16, 0),
                child: LastUpdatedNote(updatedAt: widget.cached!.updatedAt),
              ),
            if (b.sections.length > 1)
              TextButton.icon(
                style: TextButton.styleFrom(minimumSize: const Size(48, 48)),
                onPressed: () => setState(() => _all = !_all),
                icon: Icon(_all ? Icons.expand_less : Icons.expand_more),
                label: Text(_all ? l.briefing_show_less : l.briefing_read_all),
              ),
          ],
        ),
      ),
    );
  }
}

class _BulletRow extends StatelessWidget {
  const _BulletRow({required this.briefing, required this.bullet});

  final Briefing briefing;
  final BriefingBullet bullet;

  @override
  Widget build(BuildContext context) {
    final target = briefing.target(bullet);
    final path = target == null ? null : briefingPath(target);
    final text = Text(
      bullet.text,
      style: Theme.of(context).textTheme.bodyLarge,
    );
    final row = Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Padding(
          padding: EdgeInsets.only(top: 6, right: 8),
          child: Icon(Icons.circle, size: 8, color: AtolColors.neutral),
        ),
        Expanded(child: text),
        if (path != null) const Icon(Icons.chevron_right),
      ],
    );
    if (path == null) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 6),
        child: row,
      );
    }
    return InkWell(
      borderRadius: BorderRadius.circular(8),
      onTap: () => context.push(path),
      child: ConstrainedBox(
        constraints: const BoxConstraints(minHeight: 48),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 6),
          child: row,
        ),
      ),
    );
  }
}
