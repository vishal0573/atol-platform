import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/errors/error_codes.dart';
import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/theme/status_style.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/core/widgets/last_updated_note.dart';
import 'package:atol_mobile/features/email/data/email_providers.dart';
import 'package:atol_mobile/features/email/domain/email_models.dart';
import 'package:atol_mobile/features/email/presentation/email_widgets.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:skeletonizer/skeletonizer.dart';

/// True when email is simply not switched on (no mailbox connected, provider
/// not configured): shown as a calm note, not as an error.
bool emailNotAvailable(Failure f) =>
    f.code == ErrorCodes.mailboxNotConnected ||
    f.code == ErrorCodes.providerUnavailable;

/// "Unanswered emails" card on the management overview (ATOL-509).
class EmailCard extends ConsumerWidget {
  const EmailCard({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    return ref
        .watch(emailDigestProvider)
        .when(
          loading: () => const Skeletonizer(
            child: Card(
              margin: EdgeInsets.zero,
              child: Padding(
                padding: EdgeInsets.all(16),
                child: Text('Unanswered emails placeholder text'),
              ),
            ),
          ),
          error: (e, _) {
            final f = failureFrom(e);
            if (f is ForbiddenFailure) return const SizedBox.shrink();
            return EmailCardView(
              note: emailNotAvailable(f) ? l.email_not_connected : null,
              onRetry: emailNotAvailable(f)
                  ? null
                  : () => ref.invalidate(emailDigestProvider),
            );
          },
          data: (cached) => EmailCardView(digest: cached.value, cached: cached),
        );
  }
}

class EmailCardView extends StatelessWidget {
  const EmailCardView({
    this.digest,
    this.cached,
    this.note,
    this.onRetry,
    super.key,
  });

  final EmailDigest? digest;
  final Cached<EmailDigest>? cached;

  /// Calm explanation instead of figures.
  final String? note;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final d = digest;
    final body = Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(Icons.mail_outline, color: AtolColors.blue, size: 28),
              const SizedBox(width: 12),
              Expanded(child: Text(l.email_card_title, style: t.titleMedium)),
              if (d != null) const Icon(Icons.chevron_right),
            ],
          ),
          if (d != null) ...[
            const SizedBox(height: 8),
            Text(
              l.email_unanswered_count(d.unanswered),
              style: t.headlineSmall?.copyWith(fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                MiniChip(
                  color: d.overdue > 0 ? StatusColor.red : StatusColor.grey,
                  icon: Icons.alarm,
                  text: '${l.email_overdue}: ${Inr.count(d.overdue)}',
                ),
                MiniChip(
                  color: d.urgent > 0 ? StatusColor.orange : StatusColor.grey,
                  icon: Icons.priority_high,
                  text: '${l.email_urgent}: ${Inr.count(d.urgent)}',
                ),
              ],
            ),
            if (cached?.fromCache ?? false)
              Transform.translate(
                offset: const Offset(-16, 0),
                child: LastUpdatedNote(updatedAt: cached!.updatedAt),
              ),
          ],
          if (note != null) ...[
            const SizedBox(height: 8),
            Text(note!, style: t.bodyMedium),
          ],
          if (onRetry != null)
            TextButton.icon(
              style: TextButton.styleFrom(minimumSize: const Size(48, 48)),
              onPressed: onRetry,
              icon: const Icon(Icons.refresh),
              label: Text(l.common_retry),
            ),
        ],
      ),
    );
    return Card(
      margin: EdgeInsets.zero,
      clipBehavior: Clip.antiAlias,
      color: d == null ? AtolColors.neutralTint : null,
      child: d == null
          ? body
          : Semantics(
              button: true,
              label:
                  '${l.email_card_title}: ${l.email_unanswered_count(d.unanswered)}',
              child: InkWell(
                onTap: () => context.push(Routes.emails),
                child: body,
              ),
            ),
    );
  }
}
