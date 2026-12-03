import 'dart:async';

import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/launch/contact_launcher.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/theme/status_style.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/skeleton_list.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/features/email/presentation/email_widgets.dart';
import 'package:atol_mobile/features/enquiries/data/enquiry_providers.dart';
import 'package:atol_mobile/features/enquiries/domain/pick_option.dart';
import 'package:atol_mobile/features/enquiries/presentation/enquiry_quick_post_screen.dart';
import 'package:atol_mobile/features/enquiries/presentation/picker_screen.dart';
import 'package:atol_mobile/features/vendor_finder/data/finder_providers.dart';
import 'package:atol_mobile/features/vendor_finder/domain/finder_models.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Vendor finder (ATOL-523): pick a route and a vehicle type, see past
/// vendors cheapest first, and call or WhatsApp with one tap. The number is
/// fetched (and audited) at the tap, never shown in the list.
class VendorFinderScreen extends ConsumerStatefulWidget {
  const VendorFinderScreen({
    this.initialRoute,
    this.initialVehicleType,
    super.key,
  });

  final PickOption? initialRoute;
  final PickOption? initialVehicleType;

  @override
  ConsumerState<VendorFinderScreen> createState() => _VendorFinderScreenState();
}

class _VendorFinderScreenState extends ConsumerState<VendorFinderScreen> {
  static const _periods = [0, 3, 6, 12];

  PickOption? _route;
  PickOption? _vehicleType;
  int _months = 3;

  bool _loading = false;
  Failure? _failure;
  FinderResult? _result;
  int _seq = 0;
  final _busy = <String>{};

  @override
  void initState() {
    super.initState();
    _route = widget.initialRoute;
    _vehicleType = widget.initialVehicleType;
    if (_route != null && _vehicleType != null) unawaited(_search());
  }

  Future<void> _pick(
    String title,
    PickSearch search,
    void Function(PickOption) set,
  ) async {
    final o = await pickOption(context, title: title, search: search);
    if (o == null || !mounted) return;
    setState(() => set(o));
    await _search();
  }

  Future<void> _search() async {
    final route = _route;
    final vt = _vehicleType;
    if (route == null || vt == null) return;
    final seq = ++_seq;
    setState(() {
      _loading = true;
      _failure = null;
    });
    try {
      final r = await ref
          .read(finderRepositoryProvider)
          .search(routeId: route.id, vehicleTypeId: vt.id, months: _months);
      if (!mounted || seq != _seq) return;
      setState(() {
        _result = r;
        _loading = false;
      });
    } on Object catch (e) {
      if (!mounted || seq != _seq) return;
      setState(() {
        _failure = failureFrom(e);
        _result = null;
        _loading = false;
      });
    }
  }

  Future<void> _contact(FinderVendor v, ContactChannel channel) async {
    final key = '${v.vendorId}:${channel.name}';
    if (_busy.contains(key)) return;
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy.add(key));
    try {
      final reveal = await ref
          .read(finderRepositoryProvider)
          .reveal(
            v.vendorId,
            channel,
            routeId: _route?.id,
            vehicleTypeId: _vehicleType?.id,
          );
      final uri = channel == ContactChannel.call
          ? telUri(reveal.phone)
          : whatsappUri(reveal.whatsapp);
      if (uri == null) {
        messenger.showSnackBar(SnackBar(content: Text(l.finder_no_number)));
        return;
      }
      final ok = await ref.read(externalLauncherProvider).open(uri);
      if (!ok) {
        messenger.showSnackBar(SnackBar(content: Text(l.finder_cannot_open)));
      }
    } on Object catch (e) {
      final f = failureFrom(e);
      messenger.showSnackBar(
        SnackBar(
          content: Text(
            f is NetworkFailure
                ? l.finder_needs_internet
                : failureMessage(l, f),
          ),
        ),
      );
    } finally {
      if (mounted) setState(() => _busy.remove(key));
    }
  }

  String _periodLabel(AppLocalizations l, int m) =>
      m == 0 ? l.finder_period_this_month : l.finder_period_months(m);

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final enquiries = ref.watch(enquiryRepositoryProvider);
    final finder = ref.watch(finderRepositoryProvider);
    return Scaffold(
      appBar: AtolAppBar(title: l.finder_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                PickerField(
                  label: l.finder_route,
                  icon: Icons.route,
                  value: _route?.label,
                  onTap: () => _pick(
                    l.finder_route,
                    finder.searchRoutes,
                    (o) => _route = o,
                  ),
                ),
                const SizedBox(height: 16),
                PickerField(
                  label: l.enq_vehicle_type,
                  icon: Icons.local_shipping_outlined,
                  value: _vehicleType?.label,
                  onTap: () => _pick(
                    l.enq_vehicle_type,
                    enquiries.vehicleTypes,
                    (o) => _vehicleType = o,
                  ),
                ),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 8,
                  runSpacing: 4,
                  children: [
                    for (final m in _periods)
                      ChoiceChip(
                        selected: _months == m,
                        materialTapTargetSize: MaterialTapTargetSize.padded,
                        label: Text(_periodLabel(l, m)),
                        onSelected: (_) {
                          setState(() => _months = m);
                          unawaited(_search());
                        },
                      ),
                  ],
                ),
                const SizedBox(height: 16),
                ..._results(l),
              ],
            ),
          ),
        ],
      ),
    );
  }

  List<Widget> _results(AppLocalizations l) {
    if (_route == null || _vehicleType == null) {
      return [
        EmptyHint(
          icon: Icons.manage_search,
          title: l.finder_start_title,
          body: l.finder_start_body,
        ),
      ];
    }
    if (_loading) return const [SkeletonList()];
    final f = _failure;
    if (f != null) {
      return [
        SizedBox(
          height: 360,
          child: f is ForbiddenFailure
              ? const ForbiddenView()
              : ErrorView(failure: f, onRetry: _search),
        ),
      ];
    }
    final r = _result;
    if (r == null) return const [];
    if (r.vendors.isEmpty) {
      return [
        EmptyHint(
          icon: Icons.search_off,
          title: l.finder_empty_title,
          body: l.finder_empty_body,
        ),
      ];
    }
    return [
      for (final v in r.vendors)
        Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: FinderVendorCard(
            vendor: v,
            callBusy: _busy.contains('${v.vendorId}:call'),
            waBusy: _busy.contains('${v.vendorId}:whatsapp'),
            onCall: () => _contact(v, ContactChannel.call),
            onWhatsapp: () => _contact(v, ContactChannel.whatsapp),
          ),
        ),
    ];
  }
}

/// Inline empty state (inside a scrolling list).
class EmptyHint extends StatelessWidget {
  const EmptyHint({
    required this.icon,
    required this.title,
    required this.body,
    super.key,
  });

  final IconData icon;
  final String title;
  final String body;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 24),
      child: Column(
        children: [
          ExcludeSemantics(
            child: Icon(icon, size: 64, color: AtolColors.neutral),
          ),
          const SizedBox(height: 12),
          Text(title, style: t.titleLarge, textAlign: TextAlign.center),
          const SizedBox(height: 8),
          Text(body, style: t.bodyMedium, textAlign: TextAlign.center),
        ],
      ),
    );
  }
}

class FinderVendorCard extends StatelessWidget {
  const FinderVendorCard({
    required this.vendor,
    required this.onCall,
    required this.onWhatsapp,
    this.callBusy = false,
    this.waBusy = false,
    super.key,
  });

  final FinderVendor vendor;
  final VoidCallback onCall;
  final VoidCallback onWhatsapp;
  final bool callBusy;
  final bool waBusy;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final v = vendor;
    final last = v.lastTripAt == null
        ? null
        : l.finder_last_trip(AtolDates.date(v.lastTripAt!));
    return Card(
      margin: EdgeInsets.zero,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                CircleAvatar(
                  radius: 20,
                  backgroundColor: AtolColors.blue,
                  foregroundColor: Colors.white,
                  child: Text('${v.rank}'),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(v.firm, style: t.titleMedium),
                      if (v.baseCity != null)
                        Text(v.baseCity!, style: t.bodyMedium),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            if (v.hasRates)
              Wrap(
                spacing: 16,
                runSpacing: 8,
                children: [
                  if (v.lowestPaise != null)
                    _Rate(
                      label: l.finder_lowest,
                      paise: v.lowestPaise!,
                      strong: true,
                    ),
                  if (v.averagePaise != null)
                    _Rate(label: l.finder_average, paise: v.averagePaise!),
                  if (v.lastPaise != null)
                    _Rate(label: l.finder_last, paise: v.lastPaise!),
                ],
              ),
            const SizedBox(height: 8),
            Text(
              [
                l.finder_trips(v.trips),
                ?last,
                if (v.score != null) l.finder_score(v.score!.round()),
              ].join('  |  '),
              style: t.bodyMedium,
            ),
            if (v.nearby || v.lowSample) ...[
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  if (v.nearby)
                    MiniChip(
                      color: StatusColor.indigo,
                      icon: Icons.near_me_outlined,
                      text: v.viaRoute == null
                          ? l.finder_nearby
                          : l.finder_nearby_via(v.viaRoute!),
                    ),
                  if (v.lowSample)
                    MiniChip(
                      color: StatusColor.amber,
                      icon: Icons.info_outline,
                      text: l.finder_low_sample,
                    ),
                ],
              ),
            ],
            if (v.hasContact) ...[
              const SizedBox(height: 12),
              LayoutBuilder(
                builder: (context, c) {
                  final call = _ContactButton(
                    label: l.finder_call,
                    icon: Icons.call,
                    busy: callBusy,
                    onPressed: v.phoneAvailable ? onCall : null,
                  );
                  final wa = _ContactButton(
                    label: l.finder_whatsapp,
                    icon: Icons.chat,
                    tonal: true,
                    busy: waBusy,
                    onPressed: v.whatsappAvailable ? onWhatsapp : null,
                  );
                  // Large text: one button per row so no word is split.
                  final stacked =
                      MediaQuery.textScalerOf(context).scale(16) > 18;
                  return stacked
                      ? Column(
                          children: [
                            SizedBox(width: double.infinity, child: call),
                            const SizedBox(height: 8),
                            SizedBox(width: double.infinity, child: wa),
                          ],
                        )
                      : Row(
                          children: [
                            Expanded(child: call),
                            const SizedBox(width: 12),
                            Expanded(child: wa),
                          ],
                        );
                },
              ),
              if (!v.phoneAvailable || !v.whatsappAvailable)
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Icon(
                        Icons.info_outline,
                        size: 18,
                        color: AtolColors.warningText,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          !v.phoneAvailable
                              ? l.finder_no_phone
                              : (v.whatsappReason == WaReason.optedOut
                                    ? l.finder_wa_opted_out
                                    : l.finder_wa_no_number),
                          style: t.bodySmall?.copyWith(
                            color: AtolColors.warningText,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
            ],
          ],
        ),
      ),
    );
  }
}

class _Rate extends StatelessWidget {
  const _Rate({required this.label, required this.paise, this.strong = false});

  final String label;
  final int paise;
  final bool strong;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Semantics(
      container: true,
      label: '$label ${Inr.fromPaise(paise)}',
      excludeSemantics: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(label, style: t.bodySmall),
          Text(
            Inr.fromPaise(paise),
            style: (strong ? t.titleLarge : t.titleMedium)?.copyWith(
              fontWeight: FontWeight.w700,
              color: strong ? AtolColors.success : null,
            ),
          ),
        ],
      ),
    );
  }
}

class _ContactButton extends StatelessWidget {
  const _ContactButton({
    required this.label,
    required this.icon,
    required this.busy,
    required this.onPressed,
    this.tonal = false,
  });

  final String label;
  final IconData icon;
  final bool busy;
  final bool tonal;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    final enabled = onPressed != null && !busy;
    final child = busy
        ? const SizedBox.square(
            dimension: 24,
            child: CircularProgressIndicator(strokeWidth: 3),
          )
        : Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, size: 24),
              const SizedBox(width: 8),
              Flexible(child: Text(label, textAlign: TextAlign.center)),
            ],
          );
    const style = ButtonStyle(
      minimumSize: WidgetStatePropertyAll(Size.fromHeight(56)),
      padding: WidgetStatePropertyAll(EdgeInsets.symmetric(horizontal: 8)),
    );
    return Semantics(
      button: true,
      enabled: enabled,
      label: label,
      excludeSemantics: true,
      onTap: enabled ? onPressed : null,
      child: tonal
          ? FilledButton.tonal(
              style: style,
              onPressed: enabled ? onPressed : null,
              child: child,
            )
          : FilledButton(
              style: style,
              onPressed: enabled ? onPressed : null,
              child: child,
            ),
    );
  }
}
