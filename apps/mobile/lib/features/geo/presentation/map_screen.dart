import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/cached_async_view.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/core/widgets/status_chip.dart';
import 'package:atol_mobile/features/geo/data/map_providers.dart';
import 'package:atol_mobile/features/geo/domain/map_points.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Team: placements and enquiries with a known route (ATOL-631). No map
/// package is in the vetted catalog and no Google key exists yet, so the
/// screen is a list with a clear "map not switched on" note; every job opens
/// the "near the pick-up" screen, and places open in the Maps app.
class MapScreen extends ConsumerWidget {
  const MapScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    return Scaffold(
      appBar: AtolAppBar(title: l.map_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: CachedAsyncView<MapPoints>(
              value: ref.watch(mapPointsProvider),
              onRefresh: () async {
                ref.invalidate(mapPointsProvider);
                try {
                  await ref.read(mapPointsProvider.future);
                } on Object {
                  // The screen shows its own error state.
                }
              },
              builder: (context, points) => MapListBody(
                points: points,
                onOpen: (r) => context.push(Routes.nearby, extra: r),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class MapListBody extends StatelessWidget {
  const MapListBody({required this.points, required this.onOpen, super.key});

  final MapPoints points;
  final void Function(MapRequirement) onOpen;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Semantics(
          container: true,
          label: '${l.map_not_configured_title}. ${l.map_not_configured_body}',
          excludeSemantics: true,
          child: Card(
            margin: EdgeInsets.zero,
            color: AtolColors.neutralTint,
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(
                    Icons.map_outlined,
                    size: 32,
                    color: AtolColors.neutral,
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(l.map_not_configured_title, style: t.titleMedium),
                        const SizedBox(height: 4),
                        Text(l.map_not_configured_body, style: t.bodyMedium),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
        const SizedBox(height: 12),
        if (points.requirements.isEmpty)
          SizedBox(
            height: 320,
            child: EmptyView(
              title: l.map_empty_title,
              body: l.map_empty_body,
              icon: Icons.location_off_outlined,
            ),
          )
        else
          for (final r in points.requirements)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: _RequirementCard(item: r, onTap: () => onOpen(r)),
            ),
        if (points.notOnMap > 0)
          Row(
            children: [
              const Icon(
                Icons.location_off_outlined,
                color: AtolColors.neutral,
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  l.map_not_on_map(points.notOnMap),
                  style: t.bodyMedium?.copyWith(
                    color: AtolColors.textSecondary,
                  ),
                ),
              ),
            ],
          ),
      ],
    );
  }
}

class _RequirementCard extends StatelessWidget {
  const _RequirementCard({required this.item, required this.onTap});

  final MapRequirement item;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final kind = item.isEnquiry ? l.map_kind_enquiry : l.map_kind_placement;
    final route = l.map_route(item.origin.name, item.destination.name);
    return Card(
      margin: EdgeInsets.zero,
      clipBehavior: Clip.antiAlias,
      child: Semantics(
        button: true,
        label: '$kind ${item.number}. $route',
        excludeSemantics: true,
        child: InkWell(
          onTap: onTap,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 72),
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('$kind  ${item.number}', style: t.titleMedium),
                        const SizedBox(height: 4),
                        Text(route, style: t.bodyLarge),
                        const SizedBox(height: 8),
                        StatusChip(
                          entity: item.isEnquiry ? 'enquiry' : 'placement',
                          status: item.status,
                        ),
                      ],
                    ),
                  ),
                  const Icon(Icons.chevron_right),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
