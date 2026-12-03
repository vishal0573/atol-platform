import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/launch/contact_launcher.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/features/fleet/data/fleet_providers.dart';
import 'package:atol_mobile/features/fleet/domain/fleet_vehicle.dart';
import 'package:atol_mobile/features/geo/data/map_providers.dart';
import 'package:atol_mobile/features/geo/domain/map_points.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Own free vehicles at the pick-up place and the nearest vendors, for one
/// placement or enquiry (ATOL-631). Distances are straight-line (the API has
/// no vendor coordinates beyond the base place); the Maps app shows roads.
class NearbyScreen extends ConsumerWidget {
  const NearbyScreen({required this.requirement, super.key});

  final MapRequirement requirement;

  Future<void> _open(BuildContext context, WidgetRef ref, Uri uri) async {
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    if (!await ref.read(externalLauncherProvider).open(uri)) {
      messenger.showSnackBar(SnackBar(content: Text(l.nearby_maps_failed)));
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final r = requirement;
    final points = ref.watch(mapPointsProvider).value?.value;
    final fleet = ref.watch(fleetBoardProvider);
    final place = r.origin.name;
    final near = points?.vendorsNear(r.origin) ?? const [];
    return Scaffold(
      appBar: AtolAppBar(title: l.nearby_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Text(
                  '${r.isEnquiry ? l.map_kind_enquiry : l.map_kind_placement}'
                  '  ${r.number}',
                  style: t.titleLarge,
                ),
                Text(
                  l.map_route(r.origin.name, r.destination.name),
                  style: t.bodyLarge,
                ),
                const SizedBox(height: 4),
                Text(
                  l.nearby_pickup(place),
                  style: t.bodyMedium?.copyWith(
                    color: AtolColors.textSecondary,
                  ),
                ),
                const SizedBox(height: 12),
                BigButton(
                  label: l.nearby_open_maps,
                  icon: Icons.map_outlined,
                  outlined: true,
                  onPressed: () => _open(
                    context,
                    ref,
                    mapsRouteUri(r.origin, r.destination),
                  ),
                ),
                const SizedBox(height: 24),
                _Heading(
                  icon: Icons.local_shipping_outlined,
                  text: l.nearby_own_title(place),
                ),
                ...fleet.when(
                  loading: () => const [
                    Padding(
                      padding: EdgeInsets.all(16),
                      child: Center(child: CircularProgressIndicator()),
                    ),
                  ],
                  error: (e, _) => [
                    SizedBox(
                      height: 220,
                      child: ErrorView(
                        failure: failureFrom(e),
                        onRetry: () => ref.invalidate(fleetBoardProvider),
                      ),
                    ),
                  ],
                  data: (c) {
                    final here = ownFleetAt(c.value, place);
                    if (here.isEmpty) {
                      return [
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 8),
                          child: Text(
                            l.nearby_own_empty(place),
                            style: t.bodyLarge,
                          ),
                        ),
                      ];
                    }
                    return [
                      for (final v in here)
                        _InfoCard(
                          icon: Icons.check_circle_outline,
                          color: AtolColors.success,
                          title: v.regNo,
                          subtitle: v.vehicleType,
                        ),
                    ];
                  },
                ),
                const SizedBox(height: 24),
                _Heading(
                  icon: Icons.groups_outlined,
                  text: l.nearby_vendors_title,
                ),
                if (near.isEmpty)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    child: Text(l.nearby_vendors_empty, style: t.bodyLarge),
                  )
                else
                  for (final n in near)
                    _InfoCard(
                      icon: Icons.storefront_outlined,
                      color: AtolColors.blue,
                      title: n.vendor.firm,
                      subtitle: [
                        _typeLabel(l, n.vendor.type),
                        ?n.vendor.location,
                        l.nearby_km(
                          Inr.count(double.parse(n.km.toStringAsFixed(1))),
                        ),
                      ].join('  |  '),
                      trailing: IconButton(
                        tooltip: l.nearby_open_maps,
                        iconSize: 28,
                        constraints: const BoxConstraints(
                          minWidth: 48,
                          minHeight: 48,
                        ),
                        icon: const Icon(Icons.place_outlined),
                        onPressed: () => _open(
                          context,
                          ref,
                          mapsPlaceUri(n.vendor.lat, n.vendor.lng),
                        ),
                      ),
                    ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  static String _typeLabel(AppLocalizations l, String type) => switch (type) {
    'OWNER' => l.nearby_vendor_type_owner,
    'BROKER' => l.nearby_vendor_type_broker,
    _ => l.nearby_vendor_type_both,
  };
}

/// Own vehicles that are free and parked at [place] (matched by name; the
/// fleet answer carries the place name only).
List<FleetVehicle> ownFleetAt(List<FleetVehicle> all, String place) {
  final p = place.trim().toLowerCase();
  return [
    for (final v in all)
      if (v.status == FleetStatus.available &&
          (v.location ?? '').trim().toLowerCase() == p)
        v,
  ];
}

class _Heading extends StatelessWidget {
  const _Heading({required this.icon, required this.text});

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 8),
    child: Row(
      children: [
        Icon(icon, color: AtolColors.blue),
        const SizedBox(width: 8),
        Expanded(
          child: Text(text, style: Theme.of(context).textTheme.titleMedium),
        ),
      ],
    ),
  );
}

class _InfoCard extends StatelessWidget {
  const _InfoCard({
    required this.icon,
    required this.color,
    required this.title,
    required this.subtitle,
    this.trailing,
  });

  final IconData icon;
  final Color color;
  final String title;
  final String subtitle;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Card(
        margin: EdgeInsets.zero,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 64),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
            child: Row(
              children: [
                Icon(icon, color: color, size: 28),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(title, style: t.titleMedium),
                      Text(
                        subtitle,
                        style: t.bodyMedium?.copyWith(
                          color: AtolColors.textSecondary,
                        ),
                      ),
                    ],
                  ),
                ),
                ?trailing,
              ],
            ),
          ),
        ),
      ),
    );
  }
}
