import 'dart:convert';

import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/last_updated_note.dart';
import 'package:atol_mobile/core/widgets/not_sent_chip.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/skeleton_list.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/core/widgets/status_chip.dart';
import 'package:atol_mobile/features/fleet/data/fleet_providers.dart';
import 'package:atol_mobile/features/fleet/data/fleet_repository.dart';
import 'package:atol_mobile/features/fleet/domain/fleet_vehicle.dart';
import 'package:atol_mobile/features/requirements/presentation/requirement_detail_screen.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Own-fleet availability (ATOL-307). Home -> Fleet -> one tap on the status
/// button: two taps. The change is stored first and sent at once; offline it
/// stays in the outbox and the card shows "Not sent".
class FleetScreen extends ConsumerStatefulWidget {
  const FleetScreen({super.key});

  @override
  ConsumerState<FleetScreen> createState() => _FleetScreenState();
}

class _FleetScreenState extends ConsumerState<FleetScreen> {
  final _busy = <String>{};

  /// Status the user just set (until the board is reloaded).
  final _local = <String, FleetStatus>{};

  Future<void> _set(FleetVehicle v, FleetStatus s) async {
    if (_busy.contains(v.id)) return;
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy.add(v.id));
    try {
      final r = await ref.read(fleetRepositoryProvider).setStatus(v.id, s);
      if (!mounted) return;
      if (r.rejected) {
        messenger.showSnackBar(
          SnackBar(content: Text(rejectionMessage(l, r.code))),
        );
        return;
      }
      setState(() => _local[v.id] = s);
      messenger.showSnackBar(
        SnackBar(
          content: Text(r.sent ? l.fleet_saved : l.outbox_saved_will_send),
        ),
      );
      if (r.sent) ref.invalidate(fleetBoardProvider);
    } finally {
      if (mounted) setState(() => _busy.remove(v.id));
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final board = ref.watch(fleetBoardProvider);
    final unsent = ref.watch(unsentEntriesProvider).value ?? const [];
    return Scaffold(
      appBar: AtolAppBar(title: l.fleet_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () async {
                ref.invalidate(fleetBoardProvider);
                try {
                  await ref.read(fleetBoardProvider.future);
                } on Object {
                  // Error state is shown by the screen.
                }
              },
              child: board.when(
                loading: () =>
                    const SingleChildScrollView(child: SkeletonList()),
                error: (e, _) => LayoutBuilder(
                  builder: (context, c) => SingleChildScrollView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    child: SizedBox(
                      height: c.maxHeight,
                      child: failureFrom(e) is ForbiddenFailure
                          ? const ForbiddenView()
                          : ErrorView(
                              failure: failureFrom(e),
                              onRetry: () => ref.invalidate(fleetBoardProvider),
                            ),
                    ),
                  ),
                ),
                data: (cached) => FleetList(
                  vehicles: cached.value,
                  fromCache: cached.fromCache,
                  updatedAt: cached.updatedAt,
                  unsent: unsent,
                  local: _local,
                  busy: _busy,
                  onSet: _set,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Status waiting in the outbox for [vehicleId], newest first.
({FleetStatus status, bool failed})? queuedStatus(
  List<OutboxEntry> unsent,
  String vehicleId,
) {
  final e = unsent
      .where((e) => FleetRepository.vehicleIdOf(e.path) == vehicleId)
      .lastOrNull;
  if (e == null || e.body == null) return null;
  try {
    final s = FleetStatus.parse((jsonDecode(e.body!) as Map)['status']);
    return (status: s, failed: e.status == OutboxStatus.failed);
  } on Object {
    return null;
  }
}

class FleetList extends StatelessWidget {
  const FleetList({
    required this.vehicles,
    required this.unsent,
    required this.onSet,
    this.fromCache = false,
    this.updatedAt,
    this.local = const {},
    this.busy = const {},
    super.key,
  });

  final List<FleetVehicle> vehicles;
  final bool fromCache;
  final DateTime? updatedAt;
  final List<OutboxEntry> unsent;
  final Map<String, FleetStatus> local;
  final Set<String> busy;
  final void Function(FleetVehicle, FleetStatus) onSet;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    if (vehicles.isEmpty) {
      return LayoutBuilder(
        builder: (context, c) => SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          child: SizedBox(
            height: c.maxHeight,
            child: EmptyView(
              title: l.fleet_empty_title,
              body: l.fleet_empty_body,
              icon: Icons.local_shipping_outlined,
            ),
          ),
        ),
      );
    }
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.all(16),
      children: [
        if (fromCache) LastUpdatedNote(updatedAt: updatedAt),
        for (final v in vehicles)
          Padding(
            padding: const EdgeInsets.only(top: 12),
            child: _VehicleCard(
              v: v,
              queued: queuedStatus(unsent, v.id),
              shown: local[v.id] ?? v.status,
              busy: busy.contains(v.id),
              onSet: onSet,
            ),
          ),
      ],
    );
  }
}

class _VehicleCard extends StatelessWidget {
  const _VehicleCard({
    required this.v,
    required this.queued,
    required this.shown,
    required this.busy,
    required this.onSet,
  });

  final FleetVehicle v;
  final ({FleetStatus status, bool failed})? queued;
  final FleetStatus shown;
  final bool busy;
  final void Function(FleetVehicle, FleetStatus) onSet;

  static IconData _icon(FleetStatus s) => switch (s) {
    FleetStatus.available => Icons.check_circle_outline,
    FleetStatus.onTrip => Icons.local_shipping_outlined,
    FleetStatus.maintenance => Icons.build_outlined,
  };

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final current = queued?.status ?? shown;
    String label(FleetStatus s) => switch (s) {
      FleetStatus.available => l.fleet_set_available,
      FleetStatus.onTrip => l.fleet_set_on_trip,
      FleetStatus.maintenance => l.fleet_set_maintenance,
    };
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(v.regNo, style: t.titleLarge),
            Text(
              v.location == null
                  ? v.vehicleType
                  : '${v.vehicleType}  |  ${v.location}',
              style: t.bodyMedium?.copyWith(color: AtolColors.textSecondary),
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                StatusChip(entity: 'fleet_vehicle', status: current.key),
                if (queued != null) NotSentChip(failed: queued!.failed),
              ],
            ),
            if (v.stale && queued == null)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Row(
                  children: [
                    const Icon(
                      Icons.history,
                      size: 20,
                      color: AtolColors.warningText,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        l.fleet_stale,
                        style: t.bodySmall?.copyWith(
                          color: AtolColors.warningText,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final s in FleetStatus.values)
                  if (s != current)
                    ConstrainedBox(
                      constraints: const BoxConstraints(
                        minHeight: 56,
                        minWidth: 140,
                      ),
                      child: FilledButton.tonal(
                        onPressed: busy ? null : () => onSet(v, s),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(_icon(s), size: 24),
                            const SizedBox(width: 8),
                            Flexible(
                              child: Text(
                                label(s),
                                textAlign: TextAlign.center,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
