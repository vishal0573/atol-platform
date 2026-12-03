import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/skeleton_list.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/features/email/data/email_providers.dart';
import 'package:atol_mobile/features/email/domain/email_models.dart';
import 'package:atol_mobile/features/email/presentation/email_card.dart';
import 'package:atol_mobile/features/email/presentation/email_widgets.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Unanswered emails in my area (ATOL-509), overdue first. One job: pick a
/// thread to read its summary.
class EmailListScreen extends ConsumerStatefulWidget {
  const EmailListScreen({this.initialFilter = 'all', super.key});

  /// `all`, `overdue` or `urgent`.
  final String initialFilter;

  @override
  ConsumerState<EmailListScreen> createState() => _EmailListScreenState();
}

class _EmailListScreenState extends ConsumerState<EmailListScreen> {
  late String _filter = widget.initialFilter;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final list = ref.watch(emailListProvider(_filter));
    return Scaffold(
      appBar: AtolAppBar(title: l.email_list_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
            child: Align(
              alignment: AlignmentDirectional.centerStart,
              child: Wrap(
                spacing: 8,
                runSpacing: 4,
                children: [
                  for (final f in const ['all', 'overdue', 'urgent'])
                    ChoiceChip(
                      selected: _filter == f,
                      showCheckmark: true,
                      materialTapTargetSize: MaterialTapTargetSize.padded,
                      label: Text(switch (f) {
                        'overdue' => l.email_overdue,
                        'urgent' => l.email_urgent,
                        _ => l.email_filter_all,
                      }),
                      onSelected: (_) => setState(() => _filter = f),
                    ),
                ],
              ),
            ),
          ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () async {
                ref.invalidate(emailListProvider(_filter));
                try {
                  await ref.read(emailListProvider(_filter).future);
                } on Object {
                  // The error state is shown below.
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
                            : emailNotAvailable(f)
                            ? EmptyView(
                                title: l.email_not_connected_title,
                                body: l.email_not_connected,
                                icon: Icons.mail_lock_outlined,
                              )
                            : ErrorView(
                                failure: f,
                                onRetry: () => ref.invalidate(
                                  emailListProvider(_filter),
                                ),
                              ),
                      ),
                    ),
                  );
                },
                data: (rows) => rows.isEmpty
                    ? LayoutBuilder(
                        builder: (context, c) => SingleChildScrollView(
                          physics: const AlwaysScrollableScrollPhysics(),
                          child: SizedBox(
                            height: c.maxHeight,
                            child: EmptyView(
                              title: l.email_empty_title,
                              body: l.email_empty_body,
                              icon: Icons.mark_email_read_outlined,
                            ),
                          ),
                        ),
                      )
                    : ListView.separated(
                        physics: const AlwaysScrollableScrollPhysics(),
                        padding: const EdgeInsets.all(16),
                        itemCount: rows.length,
                        separatorBuilder: (_, _) => const SizedBox(height: 12),
                        itemBuilder: (_, i) => EmailRowCard(row: rows[i]),
                      ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class EmailRowCard extends StatelessWidget {
  const EmailRowCard({required this.row, super.key});

  final EmailThreadRow row;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final due = dueText(context, row);
    return Card(
      margin: EdgeInsets.zero,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => context.push(Routes.emailThread(row.id)),
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 72),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(row.subject, style: t.titleMedium),
                      if (row.sender.isNotEmpty)
                        Text(row.sender, style: t.bodyMedium),
                      if (due != null) Text(due, style: t.bodySmall),
                      const SizedBox(height: 8),
                      ThreadChips(row: row),
                    ],
                  ),
                ),
                const Icon(Icons.chevron_right),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
