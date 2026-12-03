import 'dart:convert';

import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/data/outbox_submitter.dart';
import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/core/utils/inr_input.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/info_row.dart';
import 'package:atol_mobile/core/widgets/last_updated_note.dart';
import 'package:atol_mobile/core/widgets/not_sent_chip.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/rate_field.dart';
import 'package:atol_mobile/core/widgets/skeleton_list.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/features/quotes/data/quotes_providers.dart';
import 'package:atol_mobile/features/quotes/data/quotes_repository.dart';
import 'package:atol_mobile/features/quotes/domain/quote_models.dart';
import 'package:atol_mobile/features/quotes/presentation/quote_form_widgets.dart';
import 'package:atol_mobile/features/requirements/data/requirements_providers.dart';
import 'package:atol_mobile/features/requirements/domain/vendor_requirement.dart';
import 'package:atol_mobile/features/requirements/presentation/requirement_detail_screen.dart';
import 'package:atol_mobile/features/requirements/presentation/requirement_widgets.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart' show ScrollCacheExtent;
import 'package:flutter_riverpod/flutter_riverpod.dart';

const int _maxRupees = 100000000; // API limit: 10,000,000,000 paise

/// Partner one-screen quote (ATOL-408) and edit / withdraw (ATOL-409): rate
/// with voice, vehicles, availability, remarks. A quote already live on the
/// requirement opens pre-filled and is saved as a revision until the deadline.
/// Everything is queued in the outbox when there is no network.
class QuoteScreen extends ConsumerStatefulWidget {
  const QuoteScreen({
    required this.kind,
    required this.id,
    this.quoteId,
    super.key,
  });

  /// `enquiry` or `placement`.
  final String kind;
  final String id;
  final String? quoteId;

  @override
  ConsumerState<QuoteScreen> createState() => _QuoteScreenState();
}

class _QuoteScreenState extends ConsumerState<QuoteScreen> {
  final _form = GlobalKey<FormState>();
  final _rate = TextEditingController();
  final _remarks = TextEditingController();
  late final String _clientRequestId = ref
      .read(quotesRepositoryProvider)
      .newClientRequestId();

  bool _initialised = false;
  int _qty = 1;
  QuoteAvailability _availability = QuoteAvailability.now;
  DateTime? _availableAt;
  String? _lineId;
  String? _dateError;
  String? _error;
  bool _conflict = false;
  bool _busy = false;

  ({String kind, String id}) get _key => (kind: widget.kind, id: widget.id);

  @override
  void dispose() {
    _rate.dispose();
    _remarks.dispose();
    super.dispose();
  }

  RequirementLine? _line(VendorRequirementDetail d) {
    if (d.lines.isEmpty) return null;
    return d.lines.where((l) => l.lineId == _lineId).firstOrNull ??
        d.lines.first;
  }

  MyQuote? _existing(QuoteContext c) =>
      (widget.quoteId == null ? null : c.byId(widget.quoteId!)) ??
      c.liveFor(_lineId);

  void _init(VendorRequirementDetail d, QuoteContext c) {
    if (_initialised) return;
    _initialised = true;
    final byQuote = widget.quoteId == null ? null : c.byId(widget.quoteId!);
    _lineId = byQuote?.enquiryLineId ?? d.lines.firstOrNull?.lineId;
    final q = _existing(c);
    if (q != null) {
      _lineId = q.enquiryLineId ?? _lineId;
      _rate.text = IndianGroupingFormatter.group('${q.ratePaise ~/ 100}');
      _qty = q.qtyAvailable;
      _availability = q.availability == QuoteAvailability.notAvailable
          ? QuoteAvailability.now
          : q.availability;
      _availableAt = q.availableAt?.toLocal();
      _remarks.text = q.remarks ?? '';
    } else {
      _qty = _line(d)?.qty ?? 1;
    }
  }

  /// Unsent outbox entries about this requirement.
  List<OutboxEntry> _mine(List<OutboxEntry> unsent, QuoteContext c) {
    bool about(OutboxEntry e) {
      if (e.path == QuotesRepository.submitPath ||
          e.path == QuotesRepository.declinePath) {
        try {
          final b = jsonDecode(e.body ?? '{}') as Map;
          return b['enquiryId'] == widget.id || b['placementId'] == widget.id;
        } on Object {
          return false;
        }
      }
      return c.quotes.any(
        (q) =>
            e.path == QuotesRepository.updatePath(q.id) ||
            e.path == QuotesRepository.withdrawPath(q.id),
      );
    }

    return unsent.where(about).toList();
  }

  QuoteDraft? _draft(VendorRequirementDetail d) {
    final l = AppLocalizations.of(context);
    setState(() => _dateError = null);
    final okForm = _form.currentState?.validate() ?? false;
    if (_availability == QuoteAvailability.fromDate && _availableAt == null) {
      setState(() => _dateError = l.quote_date_required);
      return null;
    }
    if (!okForm) return null;
    final rupees = IndianGroupingFormatter.rupees(_rate.text)!;
    return QuoteDraft(
      ratePaise: rupees * 100,
      qty: _qty,
      availability: _availability,
      availableAt: _availability == QuoteAvailability.fromDate
          ? _availableAt
          : null,
      remarks: _remarks.text,
      enquiryLineId: d.isEnquiry && d.lines.length > 1 ? _lineId : null,
    );
  }

  void _done(SubmitResult r, String sentText) {
    final l = AppLocalizations.of(context);
    ref
      ..invalidate(quoteContextProvider(_key))
      ..invalidate(myQuotesProvider)
      ..invalidate(vendorRequirementsProvider);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(r.sent ? sentText : l.outbox_saved_will_send)),
    );
    Navigator.of(context).pop();
  }

  Future<void> _run(
    Future<SubmitResult> Function() call,
    String sentText,
  ) async {
    final l = AppLocalizations.of(context);
    setState(() {
      _busy = true;
      _error = null;
      _conflict = false;
    });
    try {
      final r = await call();
      if (!mounted) return;
      if (r.rejected) {
        setState(() {
          _error = rejectionMessage(l, r.code);
          _conflict = r.code == 'VERSION_CONFLICT';
        });
        return;
      }
      _done(r, sentText);
    } on Failure catch (f) {
      if (mounted) setState(() => _error = failureMessage(l, f));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _submit(VendorRequirementDetail d, MyQuote? existing) async {
    if (_busy) return;
    final draft = _draft(d);
    if (draft == null) return;
    final l = AppLocalizations.of(context);
    final line = _line(d);
    final ok = await confirmDialog(
      context,
      title: l.quote_confirm_title,
      body: l.quote_confirm_body(
        Inr.format(draft.ratePaise / 100),
        draft.qty,
        line == null ? '' : l.req_route(line.origin, line.destination),
      ),
      yes: l.quote_confirm_yes,
    );
    if (!ok || !mounted) return;
    final repo = ref.read(quotesRepositoryProvider);
    await _run(
      () => existing == null
          ? repo.submit(
              kind: widget.kind,
              id: widget.id,
              draft: draft,
              clientRequestId: _clientRequestId,
            )
          : repo.update(
              quoteId: existing.id,
              draft: draft,
              revisionNo: existing.revisionNo,
            ),
      existing == null ? l.quote_sent : l.quote_updated,
    );
  }

  Future<void> _decline(VendorRequirementDetail d) async {
    if (_busy) return;
    final l = AppLocalizations.of(context);
    final ok = await confirmDialog(
      context,
      title: l.quote_decline_title,
      body: l.quote_decline_body,
      yes: l.quote_decline_yes,
    );
    if (!ok || !mounted) return;
    await _run(
      () => ref
          .read(quotesRepositoryProvider)
          .decline(
            kind: widget.kind,
            id: widget.id,
            clientRequestId: _clientRequestId,
            enquiryLineId: d.isEnquiry && d.lines.length > 1 ? _lineId : null,
          ),
      l.quote_declined_done,
    );
  }

  Future<void> _withdraw(MyQuote q) async {
    if (_busy) return;
    final l = AppLocalizations.of(context);
    final ok = await confirmDialog(
      context,
      title: l.quote_withdraw_title,
      body: l.quote_withdraw_body,
      yes: l.quote_withdraw_yes,
      no: l.quote_withdraw_keep,
    );
    if (!ok || !mounted) return;
    await _run(
      () => ref.read(quotesRepositoryProvider).withdraw(q.id),
      l.quote_withdrawn_done,
    );
  }

  Future<void> _cancelUnsent(List<OutboxEntry> entries) async {
    final outbox = ref.read(outboxRepositoryProvider);
    for (final e in entries) {
      await outbox.discard(e.id);
    }
  }

  void _refresh() {
    setState(() {
      _initialised = false;
      _error = null;
      _conflict = false;
    });
    ref.invalidate(quoteContextProvider(_key));
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final detail = ref.watch(vendorRequirementDetailProvider(_key));
    final ctx = ref.watch(quoteContextProvider(_key));
    final unsent = ref.watch(unsentEntriesProvider).value ?? const [];
    final editing = widget.quoteId != null;
    return Scaffold(
      appBar: AtolAppBar(
        title: editing ? l.quote_edit_title : l.quote_title,
      ),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: switch ((detail, ctx)) {
              (AsyncData(:final value), AsyncData(value: final c)) => () {
                _init(value.value, c.value);
                return _body(value.value, c, unsent);
              }(),
              (AsyncError(:final error), _) ||
              (_, AsyncError(:final error)) => _errorView(error),
              _ => const SingleChildScrollView(child: SkeletonList()),
            },
          ),
        ],
      ),
    );
  }

  Widget _errorView(Object e) {
    final l = AppLocalizations.of(context);
    final f = failureFrom(e);
    if (f is ForbiddenFailure) return const ForbiddenView();
    if (f.code == 'NOT_FOUND') {
      return EmptyView(title: l.err_not_found, icon: Icons.search_off);
    }
    return ErrorView(
      failure: f,
      onRetry: () => ref
        ..invalidate(vendorRequirementDetailProvider(_key))
        ..invalidate(quoteContextProvider(_key)),
    );
  }

  Widget _body(
    VendorRequirementDetail d,
    Cached<QuoteContext> cachedCtx,
    List<OutboxEntry> unsent,
  ) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final c = cachedCtx.value;
    final fromCache = cachedCtx.fromCache;
    final existing = _existing(c);
    final queued = _mine(unsent, c);
    final failedEntry = queued
        .where((e) => e.status == OutboxStatus.failed)
        .firstOrNull;
    final locked = existing?.locked ?? false;
    final closed = !c.open;
    final canEdit = !closed && !locked && queued.isEmpty;
    final line = _line(d);
    final isEdit = existing != null;
    return Form(
      key: _form,
      child: ListView(
        // Build every field so validate() reaches fields scrolled off-screen.
        scrollCacheExtent: const ScrollCacheExtent.pixels(5000),
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
        children: [
          if (fromCache) LastUpdatedNote(updatedAt: cachedCtx.updatedAt),
          Text(d.number, style: t.headlineSmall),
          const SizedBox(height: 4),
          if (line != null) ...[
            RouteHeading(
              origin: line.origin,
              destination: line.destination,
              style: t.titleLarge,
            ),
            Text(lineSummary(l, line), style: t.bodyLarge),
          ],
          if (c.quoteDeadlineAt != null)
            InfoRow(
              icon: Icons.timer_outlined,
              label: l.req_quote_deadline,
              value: dateTimeText(context, c.quoteDeadlineAt!),
            ),
          const SizedBox(height: 8),
          if (queued.isNotEmpty) ...[
            _NotSentCard(
              failed: failedEntry != null,
              text: failedEntry != null
                  ? rejectionMessage(l, failedEntry.lastError)
                  : l.quote_not_sent_body,
              onCancel: () => _cancelUnsent(queued),
            ),
          ] else if (closed) ...[
            InlineNotice(
              text: l.err_quote_deadline_passed,
              icon: Icons.timer_off,
              warning: true,
            ),
            const SizedBox(height: 8),
          ] else if (locked) ...[
            InlineNotice(
              text: l.err_quote_locked,
              icon: Icons.lock_outline,
              warning: true,
            ),
            const SizedBox(height: 8),
          ],
          if (existing != null && existing.revisionNo > 1)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Text(
                l.quote_revision(existing.revisionNo),
                style: t.bodyMedium?.copyWith(color: AtolColors.textSecondary),
              ),
            ),
          if (d.isEnquiry && d.lines.length > 1 && !isEdit) ...[
            Text(l.quote_pick_line, style: t.titleMedium),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final ln in d.lines)
                  ChoiceChip(
                    label: Text(l.req_route(ln.origin, ln.destination)),
                    labelPadding: const EdgeInsets.symmetric(vertical: 10),
                    selected: ln.lineId == (_lineId ?? d.lines.first.lineId),
                    onSelected: canEdit
                        ? (_) => setState(() {
                            _lineId = ln.lineId;
                            _qty = ln.qty;
                          })
                        : null,
                  ),
              ],
            ),
            const SizedBox(height: 16),
          ],
          if (c.lastRatePaise != null && !isEdit)
            Card(
              color: AtolColors.blue50,
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Row(
                  children: [
                    const Icon(Icons.history, color: AtolColors.blue),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Text(
                        l.quote_last_rate(
                          Inr.fromPaise(c.lastRatePaise!),
                          c.lastRateAt == null
                              ? ''
                              : AtolDates.date(c.lastRateAt!),
                        ),
                        style: t.bodyLarge,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          const SizedBox(height: 16),
          RateField(
            key: const ValueKey('rate-field'),
            controller: _rate,
            label: l.quote_rate_label,
            enabled: canEdit,
            validator: (v) {
              final r = IndianGroupingFormatter.rupees(v ?? '');
              if (r == null || r < 1) return l.quote_rate_required;
              if (r > _maxRupees) return l.quote_rate_too_high;
              return null;
            },
          ),
          const SizedBox(height: 20),
          QuantityStepper(
            value: _qty,
            max: line?.qty ?? 500,
            enabled: canEdit,
            onChanged: (v) => setState(() => _qty = v),
          ),
          const SizedBox(height: 20),
          AvailabilityPicker(
            value: _availability,
            at: _availableAt,
            error: _dateError,
            enabled: canEdit,
            onValue: (v) => setState(() => _availability = v),
            onAt: (v) => setState(() {
              _availableAt = v;
              _dateError = null;
            }),
          ),
          const SizedBox(height: 20),
          TextFormField(
            controller: _remarks,
            enabled: canEdit,
            maxLength: 500,
            maxLines: 3,
            minLines: 2,
            textCapitalization: TextCapitalization.sentences,
            decoration: InputDecoration(
              labelText: l.quote_remarks_label,
              prefixIcon: const Icon(Icons.notes),
            ),
          ),
          if (_error != null) ...[
            const SizedBox(height: 8),
            InlineNotice(
              text: _error!,
              action: _conflict
                  ? OutlinedButton.icon(
                      onPressed: _refresh,
                      icon: const Icon(Icons.refresh),
                      label: Text(l.common_retry),
                    )
                  : null,
            ),
          ],
          const SizedBox(height: 16),
          BigButton(
            label: isEdit ? l.quote_save : l.quote_submit,
            icon: Icons.send,
            loading: _busy,
            onPressed: canEdit ? () => _submit(d, existing) : null,
          ),
          const SizedBox(height: 12),
          if (isEdit && existing.isLive)
            BigButton(
              label: l.quote_withdraw,
              icon: Icons.undo,
              outlined: true,
              onPressed: canEdit ? () => _withdraw(existing) : null,
            )
          else if (!isEdit)
            BigButton(
              label: l.quote_not_available,
              icon: Icons.close,
              outlined: true,
              onPressed: canEdit ? () => _decline(d) : null,
            ),
        ],
      ),
    );
  }
}

class _NotSentCard extends StatelessWidget {
  const _NotSentCard({
    required this.failed,
    required this.text,
    required this.onCancel,
  });

  final bool failed;
  final String text;
  final VoidCallback onCancel;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            NotSentChip(failed: failed),
            const SizedBox(height: 8),
            Text(text),
            const SizedBox(height: 8),
            OutlinedButton.icon(
              style: OutlinedButton.styleFrom(
                minimumSize: const Size.fromHeight(48),
              ),
              onPressed: onCancel,
              icon: const Icon(Icons.delete_outline),
              label: Text(l.quote_cancel_unsent),
            ),
          ],
        ),
      ),
    );
  }
}
