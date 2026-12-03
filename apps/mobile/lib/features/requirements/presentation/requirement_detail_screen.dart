import 'dart:convert';

import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/data/outbox_submitter.dart';
import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/error_messages.g.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/info_row.dart';
import 'package:atol_mobile/core/widgets/last_updated_note.dart';
import 'package:atol_mobile/core/widgets/not_sent_chip.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/priority_chip.dart';
import 'package:atol_mobile/core/widgets/rate_cell.dart';
import 'package:atol_mobile/core/widgets/skeleton_list.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/core/widgets/status_chip.dart';
import 'package:atol_mobile/features/auth/domain/validators.dart';
import 'package:atol_mobile/features/requirements/data/requirements_providers.dart';
import 'package:atol_mobile/features/requirements/data/vendor_requirements_repository.dart';
import 'package:atol_mobile/features/requirements/domain/vendor_requirement.dart';
import 'package:atol_mobile/features/requirements/presentation/requirement_widgets.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Partner requirement detail (ATOL-319). Shows the vehicle lines, the
/// vendor's OWN allocation lines with the rate agreed with this vendor, and
/// the two actions for a selected line: add vehicle and driver, or decline.
/// Neither the client nor other vendors are ever shown (the server removes
/// them from the response).
class RequirementDetailScreen extends ConsumerStatefulWidget {
  const RequirementDetailScreen({
    required this.kind,
    required this.id,
    super.key,
  });

  /// `enquiry` or `placement`.
  final String kind;
  final String id;

  @override
  ConsumerState<RequirementDetailScreen> createState() =>
      _RequirementDetailScreenState();
}

class _RequirementDetailScreenState
    extends ConsumerState<RequirementDetailScreen> {
  /// Lines with a decline in flight (double-submit protection).
  final _busy = <int>{};

  ({String kind, String id}) get _key => (kind: widget.kind, id: widget.id);

  Future<void> _decline(MyAllocation a) async {
    if (_busy.contains(a.lineNo)) return;
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l.req_decline_title),
        content: Text(l.req_decline_body),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(l.common_cancel),
          ),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(l.req_decline_confirm),
          ),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    setState(() => _busy.add(a.lineNo));
    try {
      final r = await ref
          .read(vendorRequirementsRepositoryProvider)
          .decline(placementId: widget.id, lineNo: a.lineNo);
      if (!mounted) return;
      messenger.showSnackBar(
        SnackBar(content: Text(_resultText(l, r, sent: l.req_decline_done))),
      );
      ref
        ..invalidate(vendorRequirementDetailProvider(_key))
        ..invalidate(vendorRequirementsProvider);
    } finally {
      if (mounted) setState(() => _busy.remove(a.lineNo));
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final detail = ref.watch(vendorRequirementDetailProvider(_key));
    final unsent = ref.watch(unsentEntriesProvider).value ?? const [];
    return Scaffold(
      appBar: AtolAppBar(title: l.req_detail_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: detail.when(
              loading: () => const SingleChildScrollView(child: SkeletonList()),
              error: (e, _) {
                final f = failureFrom(e);
                if (f is ForbiddenFailure) return const ForbiddenView();
                if (f.code == 'NOT_FOUND') {
                  return EmptyView(
                    title: l.err_not_found,
                    icon: Icons.search_off,
                  );
                }
                return ErrorView(
                  failure: f,
                  onRetry: () =>
                      ref.invalidate(vendorRequirementDetailProvider(_key)),
                );
              },
              data: (cached) => RefreshIndicator(
                onRefresh: () async {
                  ref.invalidate(vendorRequirementDetailProvider(_key));
                  try {
                    await ref.read(
                      vendorRequirementDetailProvider(_key).future,
                    );
                  } on Object {
                    // Error state is shown by the screen.
                  }
                },
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
                  children: [
                    if (cached.fromCache)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: LastUpdatedNote(updatedAt: cached.updatedAt),
                      ),
                    DetailBody(
                      d: cached.value,
                      unsent: unsent,
                      busy: _busy,
                      onAddVehicle: (a) => context.push(
                        Routes.addVehicle(cached.value.id, a.lineNo),
                      ),
                      onDecline: _decline,
                      onQuote: () => context.push(
                        Routes.quote(widget.kind, widget.id),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Text for the outcome of an outbox write: sent, queued ("not sent") or a
/// business rejection by error code.
String _resultText(AppLocalizations l, SubmitResult r, {required String sent}) {
  if (r.sent) return sent;
  if (r.queued) return l.outbox_saved_will_send;
  return rejectionMessage(l, r.code);
}

/// Localised message for a rejected write (code from the outbox entry).
String rejectionMessage(AppLocalizations l, String? code) {
  final byCode = code == null ? null : errorMessageForCode(l, code);
  return byCode ?? l.err_unknown;
}

/// Quotes are taken while the requirement is posted or collecting quotes.
bool _quotable(VendorRequirementDetail d) => d.isEnquiry
    ? d.status == 'posted' || d.status == 'quoting'
    : d.status == 'posted' || d.status == 'quotes_received';

/// Content of the detail screen (also pumped directly in golden tests).
class DetailBody extends StatelessWidget {
  const DetailBody({
    required this.d,
    required this.unsent,
    required this.onAddVehicle,
    required this.onDecline,
    this.onQuote,
    this.busy = const {},
    super.key,
  });

  /// Opens the one-screen quote; null hides the button.
  final VoidCallback? onQuote;
  final VendorRequirementDetail d;
  final List<OutboxEntry> unsent;
  final Set<int> busy;
  final void Function(MyAllocation) onAddVehicle;
  final void Function(MyAllocation) onDecline;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(d.number, style: t.headlineSmall),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            StatusChip(
              entity: d.isEnquiry ? 'enquiry' : 'placement',
              status: d.status,
            ),
            PriorityChip(priority: d.priority),
          ],
        ),
        if (onQuote != null && _quotable(d)) ...[
          const SizedBox(height: 16),
          BigButton(
            label: l.quote_now,
            icon: Icons.request_quote,
            onPressed: onQuote,
          ),
        ],
        const SizedBox(height: 16),
        for (final line in d.lines)
          _LineCard(line: line, many: d.lines.length > 1),
        if (d.quoteDeadlineAt != null)
          InfoRow(
            icon: Icons.timer_outlined,
            label: l.req_quote_deadline,
            value: dateTimeText(context, d.quoteDeadlineAt!),
          ),
        if (d.loadingPoint != null)
          InfoRow(
            icon: Icons.upload_outlined,
            label: l.req_loading_point,
            value: d.loadingPoint!,
          ),
        if (d.unloadingPoint != null)
          InfoRow(
            icon: Icons.download_outlined,
            label: l.req_unloading_point,
            value: d.unloadingPoint!,
          ),
        if (d.remarks != null)
          InfoRow(
            icon: Icons.notes,
            label: l.req_remarks,
            value: d.remarks!,
          ),
        if (!d.isEnquiry) ...[
          const SizedBox(height: 16),
          Text(l.req_my_vehicles, style: t.titleLarge),
          const SizedBox(height: 8),
          if (d.myAllocations.isEmpty)
            Text(
              l.req_no_allocation,
              style: t.bodyMedium?.copyWith(color: AtolColors.textSecondary),
            )
          else
            for (final a in d.myAllocations)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: _AllocationCard(
                  placementId: d.id,
                  a: a,
                  unsent: unsent,
                  busy: busy.contains(a.lineNo),
                  onAddVehicle: onAddVehicle,
                  onDecline: onDecline,
                ),
              ),
        ],
      ],
    );
  }
}

class _LineCard extends StatelessWidget {
  const _LineCard({required this.line, required this.many});

  final RequirementLine line;
  final bool many;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (many)
              Text(
                l.req_line_no(line.lineNo),
                style: t.labelMedium?.copyWith(color: AtolColors.textSecondary),
              ),
            RouteHeading(
              origin: line.origin,
              destination: line.destination,
              style: t.titleLarge,
            ),
            const SizedBox(height: 4),
            Text(lineSummary(l, line), style: t.bodyLarge),
            if (line.loadingAt != null)
              MetaLine(
                icon: Icons.event,
                text: l.req_loading_on(dateTimeText(context, line.loadingAt!)),
              ),
            if (line.material != null)
              MetaLine(icon: Icons.inventory_2_outlined, text: line.material!),
            if (line.weightT != null)
              MetaLine(
                icon: Icons.scale_outlined,
                text: l.req_weight_tonnes(line.weightT!.toString()),
              ),
            if (line.specialNeeds != null)
              MetaLine(icon: Icons.info_outline, text: line.specialNeeds!),
          ],
        ),
      ),
    );
  }
}

class _AllocationCard extends StatelessWidget {
  const _AllocationCard({
    required this.placementId,
    required this.a,
    required this.unsent,
    required this.busy,
    required this.onAddVehicle,
    required this.onDecline,
  });

  final String placementId;
  final MyAllocation a;
  final List<OutboxEntry> unsent;
  final bool busy;
  final void Function(MyAllocation) onAddVehicle;
  final void Function(MyAllocation) onDecline;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final path = VendorRequirementsRepository.linePath(placementId, a.lineNo);
    final detailsEntry = unsent.where((e) => e.path == path).lastOrNull;
    final declineEntry = unsent
        .where((e) => e.path == '$path/decline')
        .lastOrNull;
    final queued = _queuedDetails(detailsEntry);
    final reg = a.vehicleRegNo ?? queued?['vehicleRegNo'];
    final driver = a.driverName ?? queued?['driverName'];
    final mobile = a.driverMobile ?? queued?['driverMobile'];
    final failedEntry = [detailsEntry, declineEntry]
        .whereType<OutboxEntry>()
        .where((e) => e.status == OutboxStatus.failed)
        .firstOrNull;
    final canAct =
        a.needsDetails && detailsEntry == null && declineEntry == null;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(l.req_vehicle_no(a.lineNo), style: t.titleMedium),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                StatusChip(entity: 'allocation_line', status: a.status),
                if (detailsEntry != null || declineEntry != null)
                  NotSentChip(failed: failedEntry != null),
              ],
            ),
            if (failedEntry != null)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Text(
                  rejectionMessage(l, failedEntry.lastError),
                  style: t.bodyMedium?.copyWith(color: AtolColors.danger),
                ),
              ),
            if (declineEntry != null && failedEntry == null)
              MetaLine(icon: Icons.undo, text: l.req_decline_queued),
            const SizedBox(height: 12),
            RateCell(label: l.req_my_rate, ratePaise: a.ratePaise),
            if (reg != null)
              InfoRow(
                icon: Icons.local_shipping_outlined,
                label: l.req_vehicle_number,
                value: reg,
              ),
            if (driver != null)
              InfoRow(
                icon: Icons.person_outline,
                label: l.req_driver,
                value: mobile == null
                    ? driver
                    : '$driver, ${formatMobile(mobile)}',
              ),
            if (a.reportingAt != null)
              InfoRow(
                icon: Icons.schedule,
                label: l.req_reporting_time,
                value: dateTimeText(context, a.reportingAt!),
              ),
            if (a.isSelected &&
                !a.detailsReceived &&
                detailsEntry == null &&
                declineEntry == null)
              Padding(
                padding: const EdgeInsets.only(top: 4, bottom: 8),
                child: Text(
                  l.req_details_needed,
                  style: t.bodyMedium?.copyWith(color: AtolColors.warningText),
                ),
              ),
            if (canAct) ...[
              const SizedBox(height: 8),
              BigButton(
                label: l.req_add_vehicle,
                icon: Icons.add_road,
                onPressed: () => onAddVehicle(a),
              ),
              const SizedBox(height: 12),
              BigButton(
                label: l.req_decline,
                icon: Icons.close,
                outlined: true,
                loading: busy,
                onPressed: () => onDecline(a),
              ),
            ] else if (failedEntry != null && a.isSelected) ...[
              const SizedBox(height: 8),
              BigButton(
                label: l.req_add_vehicle,
                icon: Icons.add_road,
                onPressed: () => onAddVehicle(a),
              ),
            ],
          ],
        ),
      ),
    );
  }

  Map<String, String>? _queuedDetails(OutboxEntry? e) {
    if (e == null || e.body == null) return null;
    try {
      return (jsonDecode(e.body!) as Map).map(
        (k, v) => MapEntry(k.toString(), v.toString()),
      );
    } on Object {
      return null;
    }
  }
}
