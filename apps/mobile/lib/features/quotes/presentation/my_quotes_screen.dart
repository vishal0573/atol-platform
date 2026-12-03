import 'dart:convert';

import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/last_updated_note.dart';
import 'package:atol_mobile/core/widgets/not_sent_chip.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/skeleton_list.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/core/widgets/status_chip.dart';
import 'package:atol_mobile/features/quotes/data/quotes_providers.dart';
import 'package:atol_mobile/features/quotes/data/quotes_repository.dart';
import 'package:atol_mobile/features/quotes/domain/quote_models.dart';
import 'package:atol_mobile/features/requirements/presentation/requirement_widgets.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

enum _Filter { all, pending, selected, notSelected }

/// "My quotes" (ATOL-409): every quote I sent, newest first, with its state
/// (submitted, revised, selected, not selected, withdrawn, late) and a
/// "Not sent" mark for anything still waiting on the phone.
class MyQuotesScreen extends ConsumerStatefulWidget {
  const MyQuotesScreen({super.key});

  @override
  ConsumerState<MyQuotesScreen> createState() => _MyQuotesScreenState();
}

class _MyQuotesScreenState extends ConsumerState<MyQuotesScreen> {
  _Filter _filter = _Filter.all;

  bool _match(MyQuote q) => switch (_filter) {
    _Filter.all => true,
    _Filter.pending => q.status == 'SUBMITTED',
    _Filter.selected => q.status == 'SELECTED',
    _Filter.notSelected => q.status == 'NOT_SELECTED',
  };

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final list = ref.watch(myQuotesProvider);
    final unsent = ref.watch(unsentEntriesProvider).value ?? const [];
    final queuedNew = [
      for (final e in unsent)
        if (e.path == QuotesRepository.submitPath) e,
    ];
    return Scaffold(
      appBar: AtolAppBar(title: l.quotes_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () async {
                ref.invalidate(myQuotesProvider);
                try {
                  await ref.read(myQuotesProvider.future);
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
                              onRetry: () => ref.invalidate(myQuotesProvider),
                            ),
                    ),
                  ),
                ),
                data: (cached) {
                  final items = cached.value.where(_match).toList();
                  return ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.all(16),
                    children: [
                      if (cached.fromCache)
                        LastUpdatedNote(updatedAt: cached.updatedAt),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          for (final f in _Filter.values)
                            ChoiceChip(
                              label: Text(_label(l, f)),
                              labelPadding: const EdgeInsets.symmetric(
                                vertical: 10,
                              ),
                              selected: _filter == f,
                              onSelected: (_) => setState(() => _filter = f),
                            ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      if (_filter == _Filter.all || _filter == _Filter.pending)
                        for (final e in queuedNew)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 12),
                            child: UnsentQuoteCard(entry: e),
                          ),
                      if (items.isEmpty && queuedNew.isEmpty)
                        SizedBox(
                          height: 320,
                          child: EmptyView(
                            title: l.quotes_empty_title,
                            body: l.quotes_empty_body,
                            icon: Icons.request_quote_outlined,
                          ),
                        )
                      else
                        for (final q in items)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 12),
                            child: MyQuoteCard(
                              quote: q,
                              notSent: unsent.any(
                                (e) =>
                                    e.path ==
                                        QuotesRepository.updatePath(q.id) ||
                                    e.path ==
                                        QuotesRepository.withdrawPath(q.id),
                              ),
                            ),
                          ),
                    ],
                  );
                },
              ),
            ),
          ),
        ],
      ),
    );
  }

  String _label(AppLocalizations l, _Filter f) => switch (f) {
    _Filter.all => l.quotes_filter_all,
    _Filter.pending => l.quotes_filter_pending,
    _Filter.selected => l.quotes_filter_selected,
    _Filter.notSelected => l.quotes_filter_not_selected,
  };
}

/// One quote in the list.
class MyQuoteCard extends StatelessWidget {
  const MyQuoteCard({required this.quote, this.notSent = false, super.key});

  final MyQuote quote;
  final bool notSent;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final req = quote.requirement;
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: req == null
            ? null
            : () => context.push(
                Routes.quote(req.pathKind, req.id, quoteId: quote.id),
              ),
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 48),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  req == null
                      ? l.quotes_requirement_unknown
                      : '${req.kind == 'ENQUIRY' ? l.team_kind_enquiry : l.team_kind_placement}  ${req.number}',
                  style: t.labelLarge?.copyWith(
                    color: AtolColors.textSecondary,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  Inr.fromPaise(quote.ratePaise),
                  style: t.headlineSmall?.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
                ),
                Text(
                  l.quotes_vehicles_offered(quote.qtyAvailable),
                  style: t.bodyMedium,
                ),
                if (quote.receivedAt != null)
                  MetaLine(
                    icon: Icons.send,
                    text: l.quotes_sent_on(
                      dateTimeText(context, quote.receivedAt!),
                    ),
                  ),
                if (req?.quoteDeadlineAt != null && quote.isLive)
                  MetaLine(
                    icon: Icons.timer_outlined,
                    text: l.quotes_edit_until(
                      dateTimeText(context, req!.quoteDeadlineAt!),
                    ),
                  ),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    StatusChip(entity: 'quote', status: quote.statusKey),
                    if (quote.isLate && quote.isLive)
                      const StatusChip(entity: 'quote', status: 'late'),
                    if (notSent) const NotSentChip(),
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

/// A quote saved on the phone that has not reached the server yet.
class UnsentQuoteCard extends StatelessWidget {
  const UnsentQuoteCard({required this.entry, super.key});

  final OutboxEntry entry;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    var rupees = '';
    String? kind;
    String? id;
    try {
      final b = jsonDecode(entry.body ?? '{}') as Map;
      final paise = (b['ratePaise'] as num?)?.toInt();
      if (paise != null) rupees = Inr.fromPaise(paise);
      if (b['enquiryId'] != null) {
        kind = 'enquiry';
        id = b['enquiryId'] as String;
      } else if (b['placementId'] != null) {
        kind = 'placement';
        id = b['placementId'] as String;
      }
    } on Object {
      // Show the card without values.
    }
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: kind == null
            ? null
            : () => context.push(Routes.quote(kind!, id!)),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(l.quotes_unsent_title, style: t.labelLarge),
              if (rupees.isNotEmpty)
                Text(
                  rupees,
                  style: t.headlineSmall?.copyWith(fontWeight: FontWeight.w700),
                ),
              const SizedBox(height: 8),
              NotSentChip(failed: entry.status == OutboxStatus.failed),
            ],
          ),
        ),
      ),
    );
  }
}
