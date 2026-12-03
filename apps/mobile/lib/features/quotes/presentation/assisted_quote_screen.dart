import 'package:atol_mobile/core/data/outbox_submitter.dart';
import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/core/utils/inr_input.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/rate_field.dart';
import 'package:atol_mobile/features/enquiries/domain/pick_option.dart';
import 'package:atol_mobile/features/enquiries/presentation/picker_screen.dart';
import 'package:atol_mobile/features/quotes/data/quotes_providers.dart';
import 'package:atol_mobile/features/quotes/domain/quote_models.dart';
import 'package:atol_mobile/features/quotes/presentation/quote_form_widgets.dart';
import 'package:atol_mobile/features/requirements/presentation/requirement_detail_screen.dart';
import 'package:atol_mobile/features/requirements/presentation/requirement_widgets.dart';
import 'package:atol_mobile/features/team_requirements/data/team_providers.dart';
import 'package:atol_mobile/features/team_requirements/domain/team_requirement.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart' show ScrollCacheExtent;
import 'package:flutter_riverpod/flutter_riverpod.dart';

const int _maxRupees = 100000000;

/// Team assisted quote entry (ATOL-410): a rate taken over the phone or read
/// from a WhatsApp reply, entered for a vendor who was sent the requirement.
/// Saved through the outbox, so it also works with no network.
class AssistedQuoteScreen extends ConsumerStatefulWidget {
  const AssistedQuoteScreen({required this.requirement, super.key});

  final TeamRequirement requirement;

  @override
  ConsumerState<AssistedQuoteScreen> createState() =>
      _AssistedQuoteScreenState();
}

class _AssistedQuoteScreenState extends ConsumerState<AssistedQuoteScreen> {
  final _form = GlobalKey<FormState>();
  final _rate = TextEditingController();
  final _note = TextEditingController();
  late final String _clientRequestId = ref
      .read(quotesRepositoryProvider)
      .newClientRequestId();

  PickOption? _vendor;
  bool _vendorMissing = false;
  String _source = 'PHONE';
  int _qty = 1;
  QuoteAvailability _availability = QuoteAvailability.now;
  DateTime? _availableAt;
  String? _lineId;
  String? _dateError;
  String? _error;
  bool _busy = false;

  TeamRequirement get _r => widget.requirement;
  String get _kind => _r.isEnquiry ? 'enquiry' : 'placement';

  @override
  void initState() {
    super.initState();
    _lineId = _r.lines.firstOrNull?.id;
    _qty = _r.lines.firstOrNull?.qty ?? _r.qty;
    if (_qty < 1) _qty = 1;
  }

  @override
  void dispose() {
    _rate.dispose();
    _note.dispose();
    super.dispose();
  }

  Future<void> _pickVendor() async {
    final l = AppLocalizations.of(context);
    final key = (kind: _kind, id: _r.id);
    final o = await pickOption(
      context,
      title: l.assist_pick_vendor,
      search: (q) async {
        final all = await ref.read(recipientVendorsProvider(key).future);
        final needle = q.trim().toLowerCase();
        return [
          for (final v in all)
            if (needle.isEmpty || v.firm.toLowerCase().contains(needle))
              PickOption(id: v.vendorId, label: v.firm, subtitle: v.type),
        ];
      },
    );
    if (o != null && mounted) {
      setState(() {
        _vendor = o;
        _vendorMissing = false;
      });
    }
  }

  Future<void> _submit() async {
    if (_busy) return;
    final l = AppLocalizations.of(context);
    setState(() {
      _dateError = null;
      _vendorMissing = _vendor == null;
    });
    final okForm = _form.currentState?.validate() ?? false;
    if (_availability == QuoteAvailability.fromDate && _availableAt == null) {
      setState(() => _dateError = l.quote_date_required);
      return;
    }
    if (!okForm || _vendor == null) return;
    final rupees = IndianGroupingFormatter.rupees(_rate.text)!;
    final draft = QuoteDraft(
      ratePaise: rupees * 100,
      qty: _qty,
      availability: _availability,
      availableAt: _availability == QuoteAvailability.fromDate
          ? _availableAt
          : null,
      enquiryLineId: _r.lines.length > 1 ? _lineId : null,
    );
    final ok = await confirmDialog(
      context,
      title: l.assist_confirm_title,
      body: l.assist_confirm_body(
        _vendor!.label,
        Inr.format(rupees),
        _qty,
      ),
      yes: l.assist_confirm_yes,
    );
    if (!ok || !mounted) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final res = await ref
          .read(quotesRepositoryProvider)
          .assisted(
            kind: _kind,
            id: _r.id,
            vendorId: _vendor!.id,
            source: _source,
            draft: draft,
            clientRequestId: _clientRequestId,
            note: _note.text,
          );
      if (!mounted) return;
      if (res.rejected) {
        setState(() => _error = rejectionMessage(l, res.code));
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            res.status == SubmitStatus.sent
                ? l.assist_saved
                : l.outbox_saved_will_send,
          ),
        ),
      );
      ref.invalidate(teamRequirementsProvider);
      Navigator.of(context).pop();
    } on Failure catch (f) {
      if (mounted) setState(() => _error = failureMessage(l, f));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AtolAppBar(title: l.assist_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: Form(
              key: _form,
              child: ListView(
                // Build every field so validate() reaches fields scrolled off-screen.
                scrollCacheExtent: const ScrollCacheExtent.pixels(5000),
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
                children: [
                  Text(_r.number, style: t.headlineSmall),
                  RouteHeading(
                    origin: _r.origin,
                    destination: _r.destination,
                    style: t.titleLarge,
                  ),
                  Text(
                    l.req_vehicles_of_type(_r.qty, _r.vehicleType),
                    style: t.bodyLarge,
                  ),
                  const SizedBox(height: 16),
                  if (_r.lines.length > 1) ...[
                    Text(l.quote_pick_line, style: t.titleMedium),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        for (final ln in _r.lines)
                          ChoiceChip(
                            label: Text(l.req_route(ln.origin, ln.destination)),
                            labelPadding: const EdgeInsets.symmetric(
                              vertical: 10,
                            ),
                            selected: ln.id == _lineId,
                            onSelected: (_) => setState(() {
                              _lineId = ln.id;
                              _qty = ln.qty;
                            }),
                          ),
                      ],
                    ),
                    const SizedBox(height: 16),
                  ],
                  Text(l.assist_vendor_label, style: t.titleMedium),
                  const SizedBox(height: 8),
                  OutlinedButton.icon(
                    style: OutlinedButton.styleFrom(
                      minimumSize: const Size.fromHeight(56),
                      alignment: Alignment.centerLeft,
                    ),
                    onPressed: _pickVendor,
                    icon: const Icon(Icons.storefront),
                    label: Text(_vendor?.label ?? l.assist_pick_vendor),
                  ),
                  if (_vendorMissing)
                    Padding(
                      padding: const EdgeInsets.only(top: 6),
                      child: Text(
                        l.assist_vendor_required,
                        style: t.bodyMedium?.copyWith(color: AtolColors.danger),
                      ),
                    ),
                  const SizedBox(height: 20),
                  Text(l.assist_source_label, style: t.titleMedium),
                  const SizedBox(height: 8),
                  SegmentedButton<String>(
                    segments: [
                      ButtonSegment(
                        value: 'PHONE',
                        icon: const Icon(Icons.phone),
                        label: Text(l.assist_source_phone),
                      ),
                      ButtonSegment(
                        value: 'WA_REPLY',
                        icon: const Icon(Icons.chat),
                        label: Text(l.assist_source_whatsapp),
                      ),
                    ],
                    selected: {_source},
                    onSelectionChanged: (s) =>
                        setState(() => _source = s.first),
                  ),
                  const SizedBox(height: 20),
                  RateField(
                    key: const ValueKey('rate-field'),
                    controller: _rate,
                    label: l.quote_rate_label,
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
                    max: 500,
                    onChanged: (v) => setState(() => _qty = v),
                  ),
                  const SizedBox(height: 20),
                  AvailabilityPicker(
                    value: _availability,
                    at: _availableAt,
                    error: _dateError,
                    onValue: (v) => setState(() => _availability = v),
                    onAt: (v) => setState(() {
                      _availableAt = v;
                      _dateError = null;
                    }),
                  ),
                  const SizedBox(height: 20),
                  TextFormField(
                    controller: _note,
                    maxLength: 200,
                    maxLines: 2,
                    decoration: InputDecoration(
                      labelText: l.assist_note_label,
                      prefixIcon: const Icon(Icons.notes),
                    ),
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 8),
                    InlineNotice(text: _error!),
                  ],
                  const SizedBox(height: 16),
                  BigButton(
                    label: l.assist_save,
                    icon: Icons.save,
                    loading: _busy,
                    onPressed: _submit,
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
