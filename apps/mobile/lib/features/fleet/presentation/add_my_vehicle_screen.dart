import 'dart:async';

import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/features/enquiries/domain/pick_option.dart';
import 'package:atol_mobile/features/enquiries/presentation/enquiry_quick_post_screen.dart'
    show PickerField;
import 'package:atol_mobile/features/enquiries/presentation/picker_screen.dart';
import 'package:atol_mobile/features/fleet/data/partner_vehicle_providers.dart';
import 'package:atol_mobile/features/fleet/data/partner_vehicles_repository.dart';
import 'package:atol_mobile/features/requirements/presentation/add_vehicle_screen.dart'
    show isValidRegNo, normaliseRegNo;
import 'package:atol_mobile/features/requirements/presentation/requirement_detail_screen.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// One screen, one job: add a vehicle I own (US-M21-04). The number and the
/// type are the only fields. Saved first, sent at once; offline it waits in
/// the outbox as "Not sent". A number that is new is checked by ATOL staff.
class AddMyVehicleScreen extends ConsumerStatefulWidget {
  const AddMyVehicleScreen({super.key});

  @override
  ConsumerState<AddMyVehicleScreen> createState() => _AddMyVehicleScreenState();
}

class _AddMyVehicleScreenState extends ConsumerState<AddMyVehicleScreen> {
  final _form = GlobalKey<FormState>();
  final _reg = TextEditingController();
  PickOption? _type;
  bool _typeMissing = false;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _reg.dispose();
    super.dispose();
  }

  Future<void> _pickType() async {
    final repo = ref.read(partnerVehiclesRepositoryProvider);
    final o = await pickOption(
      context,
      title: AppLocalizations.of(context).addv_type_label,
      search: repo.vehicleTypes,
    );
    if (o != null && mounted) {
      setState(() {
        _type = o;
        _typeMissing = false;
      });
    }
  }

  Future<void> _save() async {
    if (_busy) return;
    final okForm = _form.currentState!.validate();
    setState(() => _typeMissing = _type == null);
    if (!okForm || _type == null) return;
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final nav = Navigator.of(context);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final r = await ref
          .read(partnerVehiclesRepositoryProvider)
          .addVehicle(
            regNo: normaliseRegNo(_reg.text),
            vehicleTypeId: _type!.id,
          );
      if (!mounted) return;
      if (r.rejected) {
        setState(() => _error = rejectionMessage(l, r.code));
        return;
      }
      messenger.showSnackBar(
        SnackBar(
          content: Text(r.sent ? l.addv_saved : l.outbox_saved_will_send),
        ),
      );
      if (r.sent) ref.invalidate(partnerVehiclesProvider);
      unawaited(nav.maybePop());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AtolAppBar(title: l.addv_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: Form(
              key: _form,
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  TextFormField(
                    controller: _reg,
                    enabled: !_busy,
                    textCapitalization: TextCapitalization.characters,
                    textInputAction: TextInputAction.done,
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
                  PickerField(
                    label: l.addv_type_label,
                    icon: Icons.category_outlined,
                    value: _type?.label,
                    error: _typeMissing ? l.addv_type_required : null,
                    onTap: _busy ? null : _pickType,
                  ),
                  const SizedBox(height: 12),
                  Text(
                    l.addv_checked_note,
                    style: t.bodyMedium?.copyWith(
                      color: AtolColors.textSecondary,
                    ),
                  ),
                  if (_error != null) ...[
                    const SizedBox(height: 12),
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
                          children: [
                            const Icon(
                              Icons.error_outline,
                              color: AtolColors.danger,
                            ),
                            const SizedBox(width: 8),
                            Expanded(child: Text(_error!)),
                          ],
                        ),
                      ),
                    ),
                  ],
                  const SizedBox(height: 24),
                  BigButton(
                    label: l.addv_save,
                    icon: Icons.check_circle_outline,
                    loading: _busy,
                    onPressed: _save,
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
