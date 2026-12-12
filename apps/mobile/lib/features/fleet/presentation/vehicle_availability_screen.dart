import 'dart:async';

import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/features/fleet/data/partner_vehicle_providers.dart';
import 'package:atol_mobile/features/fleet/domain/partner_vehicle.dart';
import 'package:atol_mobile/features/geo/domain/pin_info.dart';
import 'package:atol_mobile/features/geo/presentation/pin_field.dart';
import 'package:atol_mobile/features/requirements/presentation/requirement_detail_screen.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// One screen, one job: say where and from when this vehicle is free. The PIN
/// fills the city (M22). Saved first, sent at once; offline it waits in the
/// outbox as "Not sent".
class VehicleAvailabilityScreen extends ConsumerStatefulWidget {
  const VehicleAvailabilityScreen({required this.vehicle, super.key});

  final PartnerVehicle vehicle;

  @override
  ConsumerState<VehicleAvailabilityScreen> createState() =>
      _VehicleAvailabilityScreenState();
}

class _VehicleAvailabilityScreenState
    extends ConsumerState<VehicleAvailabilityScreen> {
  PinInfo? _pin;
  bool _pinMissing = false;
  bool _busy = false;

  /// Wall-clock date and time in IST, as the user sees them.
  late DateTime _from = _initial();

  DateTime _initial() {
    final v = widget.vehicle.availableFrom;
    final now = DateTime.now();
    final ist = AtolDates.toIst(v != null && v.isAfter(now) ? v : now);
    return DateTime(ist.year, ist.month, ist.day, ist.hour, ist.minute);
  }

  /// The chosen IST wall clock as a UTC instant.
  DateTime get _fromUtc => DateTime.utc(
    _from.year,
    _from.month,
    _from.day,
    _from.hour,
    _from.minute,
  ).subtract(const Duration(hours: 5, minutes: 30));

  Future<void> _pickDate() async {
    final today = AtolDates.toIst(DateTime.now());
    final d = await showDatePicker(
      context: context,
      initialDate: _from.isBefore(DateTime(today.year, today.month, today.day))
          ? DateTime(today.year, today.month, today.day)
          : _from,
      firstDate: DateTime(today.year, today.month, today.day),
      lastDate: DateTime(
        today.year,
        today.month,
        today.day,
      ).add(const Duration(days: 60)),
    );
    if (d == null || !mounted) return;
    setState(
      () => _from = DateTime(d.year, d.month, d.day, _from.hour, _from.minute),
    );
  }

  Future<void> _pickTime() async {
    final t = await showTimePicker(
      context: context,
      initialTime: TimeOfDay(hour: _from.hour, minute: _from.minute),
    );
    if (t == null || !mounted) return;
    setState(
      () => _from = DateTime(
        _from.year,
        _from.month,
        _from.day,
        t.hour,
        t.minute,
      ),
    );
  }

  Future<void> _save() async {
    if (_busy) return;
    if (_pin == null) {
      setState(() => _pinMissing = true);
      return;
    }
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final nav = Navigator.of(context);
    setState(() => _busy = true);
    try {
      final r = await ref
          .read(partnerVehiclesRepositoryProvider)
          .markFree(widget.vehicle.id, pin: _pin!.pin, from: _fromUtc);
      if (!mounted) return;
      if (r.rejected) {
        messenger.showSnackBar(
          SnackBar(content: Text(rejectionMessage(l, r.code))),
        );
        return;
      }
      messenger.showSnackBar(
        SnackBar(
          content: Text(r.sent ? l.avail_saved : l.outbox_saved_will_send),
        ),
      );
      if (r.sent) ref.invalidate(partnerVehiclesProvider);
      nav.maybePop();
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final stamp = _fromUtc;
    return Scaffold(
      appBar: AtolAppBar(title: l.avail_form_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Text(widget.vehicle.regNo, style: t.headlineSmall),
                Text(
                  widget.vehicle.vehicleType,
                  style: t.bodyMedium?.copyWith(
                    color: AtolColors.textSecondary,
                  ),
                ),
                const SizedBox(height: 16),
                PinField(
                  label: l.avail_pin_label,
                  helper: l.avail_pin_helper,
                  onResolved: (p) => setState(() {
                    _pin = p;
                    if (p != null) _pinMissing = false;
                  }),
                ),
                if (_pinMissing)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Row(
                      children: [
                        const Icon(
                          Icons.error_outline,
                          size: 20,
                          color: AtolColors.danger,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            l.avail_pin_needed,
                            style: t.bodyMedium?.copyWith(
                              color: AtolColors.danger,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                const SizedBox(height: 16),
                Text(l.avail_when, style: t.titleMedium),
                const SizedBox(height: 8),
                BigButton(
                  label: '${l.avail_date}: ${AtolDates.date(stamp)}',
                  icon: Icons.calendar_today_outlined,
                  outlined: true,
                  onPressed: _pickDate,
                ),
                const SizedBox(height: 8),
                BigButton(
                  label: '${l.avail_time}: ${AtolDates.timeOf(context, stamp)}',
                  icon: Icons.schedule,
                  outlined: true,
                  onPressed: _pickTime,
                ),
                const SizedBox(height: 24),
                BigButton(
                  label: l.avail_save,
                  icon: Icons.check_circle_outline,
                  loading: _busy,
                  onPressed: _save,
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
