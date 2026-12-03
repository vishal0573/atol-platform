import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/skeleton_list.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/features/ai/presentation/translate_toggle.dart';
import 'package:atol_mobile/features/email/data/email_providers.dart';
import 'package:atol_mobile/features/email/domain/email_models.dart';
import 'package:atol_mobile/features/email/presentation/email_widgets.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Thread summary (ATOL-509): who wrote, how late it is, a summary the
/// manager can ask the AI for, and the latest message with a Hindi / English
/// translate toggle (ATOL-514). Replying and assigning stay on the web.
class EmailThreadScreen extends ConsumerStatefulWidget {
  const EmailThreadScreen({required this.id, super.key});

  final String id;

  @override
  ConsumerState<EmailThreadScreen> createState() => _EmailThreadScreenState();
}

class _EmailThreadScreenState extends ConsumerState<EmailThreadScreen> {
  String? _summary;
  bool _busy = false;
  Failure? _failure;

  Future<void> _summarise() async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _failure = null;
    });
    try {
      final s = await ref.read(emailRepositoryProvider).summarise(widget.id);
      if (!mounted) return;
      setState(() {
        _summary = s;
        _busy = false;
      });
    } on Object catch (e) {
      if (!mounted) return;
      setState(() {
        _failure = failureFrom(e);
        _busy = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final detail = ref.watch(emailThreadProvider(widget.id));
    return Scaffold(
      appBar: AtolAppBar(title: l.email_thread_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: detail.when(
              loading: () => const SingleChildScrollView(
                child: SkeletonList(itemCount: 3),
              ),
              error: (e, _) {
                final f = failureFrom(e);
                return f is ForbiddenFailure
                    ? const ForbiddenView()
                    : ErrorView(
                        failure: f,
                        onRetry: () =>
                            ref.invalidate(emailThreadProvider(widget.id)),
                      );
              },
              data: _body,
            ),
          ),
        ],
      ),
    );
  }

  Widget _body(EmailThreadDetail d) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final r = d.row;
    final summary = _summary ?? r.summary;
    final last = d.lastIncoming;
    final due = dueText(context, r);
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(r.subject, style: t.titleLarge),
        const SizedBox(height: 8),
        if (r.sender.isNotEmpty)
          Row(
            children: [
              const Icon(Icons.person_outline, size: 20),
              const SizedBox(width: 8),
              Expanded(child: Text(r.sender, style: t.bodyLarge)),
            ],
          ),
        if (r.ownerName != null)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Row(
              children: [
                const Icon(Icons.assignment_ind_outlined, size: 20),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(l.email_owner(r.ownerName!), style: t.bodyLarge),
                ),
              ],
            ),
          ),
        if (due != null)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Row(
              children: [
                const Icon(Icons.schedule, size: 20),
                const SizedBox(width: 8),
                Expanded(child: Text(due, style: t.bodyLarge)),
              ],
            ),
          ),
        if (d.messages.length > 1)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Text(
              l.email_message_count(Inr.count(d.messages.length)),
              style: t.bodyMedium,
            ),
          ),
        const SizedBox(height: 12),
        ThreadChips(row: r),
        const SizedBox(height: 16),
        Card(
          margin: EdgeInsets.zero,
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const Icon(Icons.auto_awesome, color: AtolColors.blue),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(l.email_summary_title, style: t.titleMedium),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                if (summary != null && summary.isNotEmpty) ...[
                  TranslatableText(text: summary),
                  const SizedBox(height: 4),
                  Text(l.email_summary_note, style: t.bodySmall),
                ] else
                  Text(l.email_summary_none, style: t.bodyMedium),
                if (_failure != null)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Semantics(
                      liveRegion: true,
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Icon(
                            Icons.info_outline,
                            size: 20,
                            color: AtolColors.warningText,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Text(
                              failureMessage(l, _failure!),
                              style: t.bodyMedium?.copyWith(
                                color: AtolColors.warningText,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                const SizedBox(height: 12),
                BigButton(
                  label: summary == null || summary.isEmpty
                      ? l.email_summarise
                      : l.email_summarise_again,
                  icon: Icons.auto_awesome,
                  outlined: true,
                  loading: _busy,
                  onPressed: _summarise,
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 16),
        if (last != null)
          Card(
            margin: EdgeInsets.zero,
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(Icons.mail_outline, color: AtolColors.blue),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(l.email_last_message, style: t.titleMedium),
                      ),
                    ],
                  ),
                  if (last.at != null)
                    Padding(
                      padding: const EdgeInsets.only(top: 4, bottom: 8),
                      child: Text(
                        '${AtolDates.date(last.at!)} ${AtolDates.timeOf(context, last.at!)}',
                        style: t.bodySmall,
                      ),
                    ),
                  TranslatableText(text: _clip(last.body)),
                ],
              ),
            ),
          ),
        const SizedBox(height: 16),
        Row(
          children: [
            const Icon(Icons.computer, size: 20, color: AtolColors.neutral),
            const SizedBox(width: 8),
            Expanded(child: Text(l.email_reply_on_web, style: t.bodyMedium)),
          ],
        ),
      ],
    );
  }

  /// The phone shows the first 1,500 characters (the API translates at most
  /// 3,000); long mails are read in full on the web.
  static String _clip(String s) {
    final t = s.trim();
    return t.length <= 1500 ? t : '${t.substring(0, 1500)}...';
  }
}
