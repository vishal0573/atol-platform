import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/features/enquiries/data/enquiry_providers.dart';
import 'package:atol_mobile/features/enquiries/data/enquiry_repository.dart';
import 'package:atol_mobile/features/enquiries/domain/pick_option.dart';
import 'package:atol_mobile/features/enquiries/presentation/picker_screen.dart';
import 'package:atol_mobile/features/geo/domain/pin_info.dart';
import 'package:atol_mobile/features/geo/presentation/pin_field.dart';
import 'package:atol_mobile/features/team_requirements/data/team_providers.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:uuid/uuid.dart';

/// Quick post of ONE enquiry from the phone (ATOL-313): client, from, to,
/// vehicle type, number of vehicles and loading time. Needs a network: the
/// post step needs the server's enquiry id, so it cannot wait in the outbox.
/// The Idempotency-Key is created once per form, so a retry after a lost
/// answer never creates a second enquiry.
class EnquiryQuickPostScreen extends ConsumerStatefulWidget {
  const EnquiryQuickPostScreen({super.key});

  @override
  ConsumerState<EnquiryQuickPostScreen> createState() =>
      _EnquiryQuickPostScreenState();
}

class _EnquiryQuickPostScreenState
    extends ConsumerState<EnquiryQuickPostScreen> {
  final _form = GlobalKey<FormState>();
  final _remarks = TextEditingController();
  final String _idempotencyKey = const Uuid().v4();

  PickOption? _client;
  PickOption? _from;
  PickOption? _to;
  PickOption? _vehicleType;
  int _qty = 1;
  DateTime? _loadingAt;
  bool _submitted = false;
  bool _busy = false;
  String? _error;
  CreatedEnquiry? _created;
  bool _posted = false;
  PinInfo? _pin;

  @override
  void dispose() {
    _remarks.dispose();
    super.dispose();
  }

  Future<void> _pick(
    String title,
    PickSearch search,
    void Function(PickOption) set, {
    String? hint,
  }) async {
    final o = await pickOption(
      context,
      title: title,
      search: search,
      hint: hint,
    );
    if (o != null && mounted) setState(() => set(o));
  }

  Future<void> _pickLoadingAt() async {
    final now = DateTime.now();
    final base = _loadingAt ?? now.add(const Duration(hours: 4));
    final date = await showDatePicker(
      context: context,
      initialDate: base,
      firstDate: DateTime(now.year, now.month, now.day),
      lastDate: now.add(const Duration(days: 365)),
    );
    if (date == null || !mounted) return;
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(base),
    );
    if (time == null || !mounted) return;
    setState(
      () => _loadingAt = DateTime(
        date.year,
        date.month,
        date.day,
        time.hour,
        time.minute,
      ),
    );
  }

  bool get _complete =>
      _client != null &&
      _from != null &&
      _to != null &&
      _vehicleType != null &&
      _loadingAt != null &&
      _loadingAt!.isAfter(DateTime.now());

  String _failureText(AppLocalizations l, Failure f) {
    if (f is ValidationFailure && f.fieldErrors.isNotEmpty) {
      return f.fieldErrors
          .map((e) => fieldErrorMessage(l, e))
          .toSet()
          .join('\n');
    }
    return failureMessage(l, f);
  }

  Future<void> _submit() async {
    if (_busy) return;
    setState(() => _submitted = true);
    if (!_complete) return;
    final l = AppLocalizations.of(context);
    final repo = ref.read(enquiryRepositoryProvider);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      var created = _created;
      if (created == null) {
        final routeId = await repo.resolveRoute(_from!.id, _to!.id);
        created = await repo.create(
          idempotencyKey: _idempotencyKey,
          clientId: _client!.id,
          routeId: routeId,
          vehicleTypeId: _vehicleType!.id,
          qty: _qty,
          loadingAt: _loadingAt!,
          remarks: _remarks.text,
        );
        if (mounted) setState(() => _created = created);
      }
      try {
        await repo.post(created.id, version: created.version);
      } on Failure catch (f) {
        if (!needsConfirmation(f) || !mounted) rethrow;
        final yes = await _confirmPost(l, f);
        if (yes != true) {
          if (mounted) setState(() => _error = l.enq_saved_not_posted);
          return;
        }
        await repo.post(
          created.id,
          version: created.version,
          confirm: f.paramList('warnings'),
        );
      }
      ref
        ..invalidate(teamEnquiriesProvider)
        ..invalidate(teamRequirementsProvider);
      if (mounted) setState(() => _posted = true);
    } on Object catch (e) {
      if (mounted) {
        final text = _failureText(l, failureFrom(e));
        setState(
          () => _error = _created == null
              ? text
              : '$text\n${l.enq_saved_not_posted}',
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  /// Shows what the server warned about: the similar enquiry numbers (`duplicates`)
  /// and, when no vendor matches, that the enquiry goes to branches only.
  Future<bool?> _confirmPost(AppLocalizations l, Failure f) {
    final duplicates = f.paramList('duplicates');
    final warnings = f.paramList('warnings');
    final lines = <String>[
      if (duplicates.isNotEmpty || warnings.contains('DUPLICATE'))
        duplicates.isEmpty
            ? l.enq_duplicate_body
            : l.enq_duplicate_body_numbers(duplicates.join(', ')),
      if (warnings.contains('NO_VENDOR_MATCH')) l.enq_no_vendor_body,
    ];
    return showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(
          warnings.contains('DUPLICATE') || duplicates.isNotEmpty
              ? l.enq_duplicate_title
              : l.enq_confirm_title,
        ),
        content: Text(
          lines.isEmpty ? l.err_confirmation_required : lines.join('\n\n'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(l.common_cancel),
          ),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(l.enq_post_anyway),
          ),
        ],
      ),
    );
  }

  void _reset() => setState(() {
    _posted = false;
    _created = null;
    _submitted = false;
    _error = null;
    _loadingAt = null;
    _qty = 1;
    _remarks.clear();
  });

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final repo = ref.read(enquiryRepositoryProvider);
    if (_posted) {
      return Scaffold(
        appBar: AtolAppBar(title: l.enq_new_title),
        body: _PostedView(
          number: _created?.number ?? '',
          onDone: () => Navigator.of(context).maybePop(),
          onAnother: _reset,
        ),
      );
    }
    String? need({required bool missing}) =>
        _submitted && missing ? l.enq_required : null;
    return Scaffold(
      appBar: AtolAppBar(title: l.enq_new_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: Form(
              key: _form,
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  PickerField(
                    label: l.enq_client,
                    icon: Icons.business,
                    value: _client?.label,
                    error: need(missing: _client == null),
                    onTap: _created != null
                        ? null
                        : () => _pick(
                            l.enq_client,
                            repo.searchClients,
                            (o) => _client = o,
                          ),
                  ),
                  const SizedBox(height: 16),
                  PickerField(
                    label: l.enq_from,
                    icon: Icons.trip_origin,
                    value: _from?.label,
                    error: need(missing: _from == null),
                    onTap: _created != null
                        ? null
                        : () => _pick(
                            l.enq_from,
                            repo.searchLocations,
                            (o) => _from = o,
                            hint: l.enq_location_hint,
                          ),
                  ),
                  const SizedBox(height: 8),
                  PinField(
                    helper: l.enq_pin_helper,
                    onResolved: (info) {
                      _pin = info;
                      final id = info?.locationId;
                      if (info != null && id != null && _created == null) {
                        setState(
                          () => _from = PickOption(id: id, label: info.city),
                        );
                      }
                    },
                  ),
                  if (_pin != null && _pin!.locationId == null)
                    Padding(
                      padding: const EdgeInsets.only(top: 4),
                      child: Text(
                        l.enq_pin_no_location,
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(
                          color: AtolColors.warningText,
                        ),
                      ),
                    ),
                  const SizedBox(height: 16),
                  PickerField(
                    label: l.enq_to,
                    icon: Icons.place,
                    value: _to?.label,
                    error: need(missing: _to == null),
                    onTap: _created != null
                        ? null
                        : () => _pick(
                            l.enq_to,
                            repo.searchLocations,
                            (o) => _to = o,
                            hint: l.enq_location_hint,
                          ),
                  ),
                  const SizedBox(height: 16),
                  PickerField(
                    label: l.enq_vehicle_type,
                    icon: Icons.local_shipping_outlined,
                    value: _vehicleType?.label,
                    error: need(missing: _vehicleType == null),
                    onTap: _created != null
                        ? null
                        : () => _pick(
                            l.enq_vehicle_type,
                            repo.vehicleTypes,
                            (o) => _vehicleType = o,
                          ),
                  ),
                  const SizedBox(height: 16),
                  _QtyStepper(
                    qty: _qty,
                    onChanged: _created != null
                        ? null
                        : (v) => setState(() => _qty = v),
                  ),
                  const SizedBox(height: 16),
                  PickerField(
                    label: l.enq_loading_time,
                    icon: Icons.event,
                    value: _loadingAt == null
                        ? null
                        : '${AtolDates.date(_loadingAt!.toUtc())} ${AtolDates.time(_loadingAt!.toUtc())}',
                    error: _submitted && _loadingAt == null
                        ? l.enq_required
                        : (_submitted &&
                                  !_complete &&
                                  _loadingAt != null &&
                                  !_loadingAt!.isAfter(DateTime.now())
                              ? l.err_loading_time_passed
                              : null),
                    onTap: _created != null ? null : _pickLoadingAt,
                  ),
                  const SizedBox(height: 16),
                  TextFormField(
                    controller: _remarks,
                    enabled: _created == null,
                    maxLines: 2,
                    maxLength: 300,
                    decoration: InputDecoration(
                      labelText: l.enq_remarks,
                      prefixIcon: const Icon(Icons.notes),
                    ),
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 8),
                    _ErrorBanner(text: _error!),
                  ],
                  const SizedBox(height: 16),
                  BigButton(
                    label: _created == null
                        ? l.enq_post_button
                        : l.enq_post_now,
                    icon: Icons.send,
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

/// A 56dp tappable field that shows the chosen value (picker opens on tap).
class PickerField extends StatelessWidget {
  const PickerField({
    required this.label,
    required this.icon,
    required this.onTap,
    this.value,
    this.error,
    super.key,
  });

  final String label;
  final IconData icon;
  final String? value;
  final String? error;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final hasValue = value != null && value!.isNotEmpty;
    return Semantics(
      button: true,
      enabled: onTap != null,
      label: hasValue ? '$label: $value' : label,
      excludeSemantics: true,
      onTap: onTap,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 56),
          child: InputDecorator(
            isEmpty: !hasValue,
            decoration: InputDecoration(
              labelText: label,
              prefixIcon: Icon(icon),
              suffixIcon: const Icon(Icons.arrow_drop_down),
              errorText: error,
              errorMaxLines: 2,
              enabled: onTap != null,
            ),
            child: hasValue ? Text(value!, style: t.bodyLarge) : null,
          ),
        ),
      ),
    );
  }
}

class _QtyStepper extends StatelessWidget {
  const _QtyStepper({required this.qty, required this.onChanged});

  final int qty;
  final ValueChanged<int>? onChanged;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Row(
      children: [
        Expanded(
          child: Text(
            l.enq_vehicles_count,
            style: Theme.of(context).textTheme.titleMedium,
          ),
        ),
        IconButton.filledTonal(
          tooltip: l.enq_fewer,
          constraints: const BoxConstraints(minWidth: 56, minHeight: 56),
          onPressed: onChanged == null || qty <= 1
              ? null
              : () => onChanged!(qty - 1),
          icon: const Icon(Icons.remove),
        ),
        SizedBox(
          width: 56,
          child: Semantics(
            liveRegion: true,
            child: Text(
              '$qty',
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.headlineSmall,
            ),
          ),
        ),
        IconButton.filledTonal(
          tooltip: l.enq_more,
          constraints: const BoxConstraints(minWidth: 56, minHeight: 56),
          onPressed: onChanged == null || qty >= 50
              ? null
              : () => onChanged!(qty + 1),
          icon: const Icon(Icons.add),
        ),
      ],
    );
  }
}

class _ErrorBanner extends StatelessWidget {
  const _ErrorBanner({required this.text});

  final String text;

  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AtolColors.dangerTint,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AtolColors.danger),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(Icons.error_outline, color: AtolColors.danger),
          const SizedBox(width: 12),
          Expanded(child: Text(text)),
        ],
      ),
    ),
  );
}

class _PostedView extends StatelessWidget {
  const _PostedView({
    required this.number,
    required this.onDone,
    required this.onAnother,
  });

  final String number;
  final VoidCallback onDone;
  final VoidCallback onAnother;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    return Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.check_circle, size: 80, color: AtolColors.success),
            const SizedBox(height: 16),
            Text(
              l.enq_posted_title,
              style: t.titleLarge,
              textAlign: TextAlign.center,
            ),
            if (number.isNotEmpty) ...[
              const SizedBox(height: 8),
              Text(number, style: t.headlineSmall),
            ],
            const SizedBox(height: 24),
            BigButton(label: l.enq_done, icon: Icons.check, onPressed: onDone),
            const SizedBox(height: 12),
            BigButton(
              label: l.enq_post_another,
              icon: Icons.add,
              outlined: true,
              onPressed: onAnother,
            ),
          ],
        ),
      ),
    );
  }
}
