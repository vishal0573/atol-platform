import 'package:atol_mobile/core/data/outbox_submitter.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/features/auth/domain/validators.dart';
import 'package:atol_mobile/features/requirements/data/requirements_providers.dart';
import 'package:atol_mobile/features/requirements/presentation/requirement_detail_screen.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Vehicle number, driver name and driver mobile for one selected line.
/// Offline the entry is queued and the detail screen shows "Not sent".
class AddVehicleScreen extends ConsumerStatefulWidget {
  const AddVehicleScreen({
    required this.placementId,
    required this.lineNo,
    super.key,
  });

  final String placementId;
  final int lineNo;

  @override
  ConsumerState<AddVehicleScreen> createState() => _AddVehicleScreenState();
}

/// Registration like MH04AB1234 (spaces and dashes are ignored).
final RegExp _regNo = RegExp(r'^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$');

/// Bharat series like 22BH1234AA (same rule as the server).
final RegExp _bhSeries = RegExp(r'^\d{2}BH\d{4}[A-Z]{1,2}$');

/// True when [normalised] (see [normaliseRegNo]) is a valid registration.
bool isValidRegNo(String normalised) =>
    _regNo.hasMatch(normalised) || _bhSeries.hasMatch(normalised);

String normaliseRegNo(String input) =>
    input.toUpperCase().replaceAll(RegExp(r'[\s-]'), '');

class _AddVehicleScreenState extends ConsumerState<AddVehicleScreen> {
  final _form = GlobalKey<FormState>();
  final _reg = TextEditingController();
  final _driver = TextEditingController();
  final _mobile = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _reg.dispose();
    _driver.dispose();
    _mobile.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy || !(_form.currentState?.validate() ?? false)) return;
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final nav = Navigator.of(context);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final r = await ref
          .read(vendorRequirementsRepositoryProvider)
          .addVehicle(
            placementId: widget.placementId,
            lineNo: widget.lineNo,
            vehicleRegNo: normaliseRegNo(_reg.text),
            driverName: _driver.text.trim(),
            driverMobile: normaliseMobileInput(_mobile.text),
          );
      if (!mounted) return;
      if (r.rejected) {
        setState(() => _error = rejectionMessage(l, r.code));
        return;
      }
      ref.invalidate(
        vendorRequirementDetailProvider((
          kind: 'placement',
          id: widget.placementId,
        )),
      );
      messenger.showSnackBar(
        SnackBar(
          content: Text(
            r.status == SubmitStatus.sent
                ? l.req_vehicle_saved
                : l.outbox_saved_will_send,
          ),
        ),
      );
      nav.pop();
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Scaffold(
      appBar: AtolAppBar(title: l.req_add_vehicle),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: Form(
              key: _form,
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  Text(
                    l.req_vehicle_no(widget.lineNo),
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                  const SizedBox(height: 16),
                  TextFormField(
                    controller: _reg,
                    textCapitalization: TextCapitalization.characters,
                    textInputAction: TextInputAction.next,
                    autofillHints: const [],
                    inputFormatters: [
                      FilteringTextInputFormatter.allow(
                        RegExp('[A-Za-z0-9 -]'),
                      ),
                      LengthLimitingTextInputFormatter(14),
                    ],
                    decoration: InputDecoration(
                      labelText: l.req_vehicle_number,
                      hintText: 'MH04AB1234',
                      prefixIcon: const Icon(Icons.local_shipping_outlined),
                    ),
                    validator: (v) {
                      final n = normaliseRegNo(v ?? '');
                      if (n.isEmpty) return l.req_vehicle_number_required;
                      return isValidRegNo(n)
                          ? null
                          : l.req_vehicle_number_invalid;
                    },
                  ),
                  const SizedBox(height: 16),
                  TextFormField(
                    controller: _driver,
                    textCapitalization: TextCapitalization.words,
                    textInputAction: TextInputAction.next,
                    decoration: InputDecoration(
                      labelText: l.req_driver_name,
                      prefixIcon: const Icon(Icons.person_outline),
                    ),
                    validator: (v) => (v ?? '').trim().length < 2
                        ? l.req_driver_name_required
                        : null,
                  ),
                  const SizedBox(height: 16),
                  TextFormField(
                    controller: _mobile,
                    keyboardType: TextInputType.phone,
                    textInputAction: TextInputAction.done,
                    inputFormatters: [
                      FilteringTextInputFormatter.allow(RegExp('[0-9 +-]')),
                      LengthLimitingTextInputFormatter(14),
                    ],
                    decoration: InputDecoration(
                      labelText: l.req_driver_mobile,
                      prefixText: '+91 ',
                      prefixIcon: const Icon(Icons.phone_outlined),
                    ),
                    onFieldSubmitted: (_) => _submit(),
                    validator: (v) {
                      final n = normaliseMobileInput(v ?? '');
                      if (n.isEmpty) return l.auth_mobile_required;
                      return isValidIndianMobile(n)
                          ? null
                          : l.auth_mobile_invalid;
                    },
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 16),
                    Semantics(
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
                            const Icon(
                              Icons.error_outline,
                              color: AtolColors.danger,
                            ),
                            const SizedBox(width: 12),
                            Expanded(child: Text(_error!)),
                          ],
                        ),
                      ),
                    ),
                  ],
                  const SizedBox(height: 24),
                  BigButton(
                    label: l.req_send_details,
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
