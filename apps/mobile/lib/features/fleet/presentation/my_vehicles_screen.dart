import 'dart:convert';

import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/last_updated_note.dart';
import 'package:atol_mobile/core/widgets/not_sent_chip.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/skeleton_list.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/core/widgets/status_chip.dart';
import 'package:atol_mobile/features/fleet/data/partner_vehicle_providers.dart';
import 'package:atol_mobile/features/fleet/data/partner_vehicles_repository.dart';
import 'package:atol_mobile/features/fleet/domain/partner_vehicle.dart';
import 'package:atol_mobile/features/requirements/presentation/requirement_detail_screen.dart';
import 'package:atol_mobile/features/requirements/presentation/requirement_widgets.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Partner "My vehicles" (US-M21-04): my own vehicles and when each is free.
/// "Not available" is one tap; "Tell when it is free" opens one screen for
/// the place and time. Changes are stored first and sent at once; offline they
/// stay in the outbox and the card shows "Not sent".
class MyVehiclesScreen extends ConsumerStatefulWidget {
  const MyVehiclesScreen({super.key});

  @override
  ConsumerState<MyVehiclesScreen> createState() => _MyVehiclesScreenState();
}

class _MyVehiclesScreenState extends ConsumerState<MyVehiclesScreen> {
  final _busy = <String>{};

  Future<void> _notAvailable(PartnerVehicle v) async {
    if (_busy.contains(v.id)) return;
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy.add(v.id));
    try {
      final r = await ref
          .read(partnerVehiclesRepositoryProvider)
          .markNotAvailable(v.id);
      if (!mounted) return;
      messenger.showSnackBar(
        SnackBar(
          content: Text(
            r.sent
                ? l.avail_saved_not
                : r.queued
                ? l.outbox_saved_will_send
                : rejectionMessage(l, r.code),
          ),
        ),
      );
      if (r.sent) ref.invalidate(partnerVehiclesProvider);
    } finally {
      if (mounted) setState(() => _busy.remove(v.id));
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final list = ref.watch(partnerVehiclesProvider);
    final unsent = ref.watch(unsentEntriesProvider).value ?? const [];
    return Scaffold(
      appBar: AtolAppBar(title: l.avail_title),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => context.push(Routes.addMyVehicle),
        icon: const Icon(Icons.add),
        label: Text(l.avail_add),
      ),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () async {
                ref.invalidate(partnerVehiclesProvider);
                try {
                  await ref.read(partnerVehiclesProvider.future);
                } on Object {
                  // The list shows its own error state.
                }
              },
              child: list.when(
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
                              onRetry: () =>
                                  ref.invalidate(partnerVehiclesProvider),
                            ),
                    ),
                  ),
                ),
                data: (cached) => MyVehiclesList(
                  vehicles: cached.value,
                  fromCache: cached.fromCache,
                  updatedAt: cached.updatedAt,
                  unsent: unsent,
                  busy: _busy,
                  onAdd: () => context.push(Routes.addMyVehicle),
                  onFree: (v) =>
                      context.push(Routes.vehicleAvailability, extra: v),
                  onNotAvailable: _notAvailable,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// What waits in the outbox for [vehicleId]: whether it says "free", and
/// whether it was refused.
({bool free, bool failed})? queuedAvailability(
  List<OutboxEntry> unsent,
  String vehicleId,
) {
  final e = unsent
      .where((e) => PartnerVehiclesRepository.vehicleIdOf(e.path) == vehicleId)
      .lastOrNull;
  if (e == null) return null;
  var free = false;
  try {
    free = e.body != null && (jsonDecode(e.body!) as Map)['available'] == true;
  } on Object {
    // Unreadable body: shown as "not available"; the entry is still "Not sent".
  }
  return (free: free, failed: e.status == OutboxStatus.failed);
}

/// A vehicle added on this phone that has not reached the server yet.
typedef QueuedAdd = ({String regNo, bool failed});

/// Adds waiting in the outbox, oldest first (shown as "Not sent").
List<QueuedAdd> queuedAdds(List<OutboxEntry> unsent) {
  final out = <QueuedAdd>[];
  for (final e in unsent) {
    if (e.method.toUpperCase() != 'POST' ||
        e.path != PartnerVehiclesRepository.addPath) {
      continue;
    }
    try {
      final reg = (jsonDecode(e.body ?? '{}') as Map)['regNo'];
      if (reg is String) {
        out.add((regNo: reg, failed: e.status == OutboxStatus.failed));
      }
    } on Object {
      // Unreadable body: the Unsent screen still lists the entry.
    }
  }
  return out;
}

class _QueuedAddCard extends StatelessWidget {
  const _QueuedAddCard({required this.add});

  final QueuedAdd add;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(add.regNo, style: t.titleLarge),
            const SizedBox(height: 12),
            NotSentChip(failed: add.failed),
          ],
        ),
      ),
    );
  }
}

/// List body (also pumped directly in tests).
class MyVehiclesList extends StatelessWidget {
  const MyVehiclesList({
    required this.vehicles,
    required this.unsent,
    required this.onFree,
    required this.onNotAvailable,
    this.onAdd,
    this.fromCache = false,
    this.updatedAt,
    this.busy = const {},
    super.key,
  });

  final List<PartnerVehicle> vehicles;
  final List<OutboxEntry> unsent;
  final bool fromCache;
  final DateTime? updatedAt;
  final Set<String> busy;
  final void Function(PartnerVehicle) onFree;
  final void Function(PartnerVehicle) onNotAvailable;

  /// Opens "Add a vehicle"; shown in the empty state.
  final VoidCallback? onAdd;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final adds = queuedAdds(unsent);
    if (vehicles.isEmpty && adds.isEmpty) {
      return LayoutBuilder(
        builder: (context, c) => SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          child: SizedBox(
            height: c.maxHeight,
            child: EmptyView(
              title: l.avail_empty_title,
              body: l.avail_empty_body,
              icon: Icons.local_shipping_outlined,
              actionLabel: onAdd == null ? null : l.avail_add,
              onAction: onAdd,
            ),
          ),
        ),
      );
    }
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
      children: [
        if (fromCache) LastUpdatedNote(updatedAt: updatedAt),
        for (final a in adds)
          Padding(
            padding: const EdgeInsets.only(top: 12),
            child: _QueuedAddCard(add: a),
          ),
        for (final v in vehicles)
          Padding(
            padding: const EdgeInsets.only(top: 12),
            child: _VehicleCard(
              v: v,
              queued: queuedAvailability(unsent, v.id),
              busy: busy.contains(v.id),
              onFree: onFree,
              onNotAvailable: onNotAvailable,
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
    required this.busy,
    required this.onFree,
    required this.onNotAvailable,
  });

  final PartnerVehicle v;
  final ({bool free, bool failed})? queued;
  final bool busy;
  final void Function(PartnerVehicle) onFree;
  final void Function(PartnerVehicle) onNotAvailable;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final shown = queued == null
        ? v.state
        : (queued!.free
              ? PartnerAvailabilityState.free
              : PartnerAvailabilityState.notAvailable);
    final freeLine =
        queued == null &&
            v.state == PartnerAvailabilityState.free &&
            v.availableFrom != null
        ? l.avail_free_line(
            dateTimeText(context, v.availableFrom!),
            v.placeName ?? v.pin ?? '',
          )
        : null;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(v.regNo, style: t.titleLarge),
            Text(
              v.vehicleType,
              style: t.bodyMedium?.copyWith(color: AtolColors.textSecondary),
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                if (!v.verified)
                  const StatusChip(
                    entity: 'partner_vehicle',
                    status: 'pending_verification',
                  )
                else if (shown != null)
                  StatusChip(entity: 'partner_vehicle', status: shown.key),
                if (queued != null) NotSentChip(failed: queued!.failed),
              ],
            ),
            if (!v.verified)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Text(
                  l.avail_pending_note,
                  style: t.bodyMedium?.copyWith(
                    color: AtolColors.textSecondary,
                  ),
                ),
              )
            else if (shown == null)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Text(
                  l.avail_none,
                  style: t.bodyMedium?.copyWith(
                    color: AtolColors.textSecondary,
                  ),
                ),
              ),
            if (freeLine != null)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Row(
                  children: [
                    const Icon(Icons.place_outlined, size: 20),
                    const SizedBox(width: 8),
                    Expanded(child: Text(freeLine, style: t.bodyMedium)),
                  ],
                ),
              ),
            if (v.blacklisted)
              Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Row(
                  children: [
                    const Icon(Icons.block, size: 20, color: AtolColors.danger),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        l.avail_blocked,
                        style: t.bodyMedium?.copyWith(color: AtolColors.danger),
                      ),
                    ),
                  ],
                ),
              ),
            if (v.verified) ...[
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  if (!v.blacklisted)
                    _Action(
                      icon: Icons.check_circle_outline,
                      label: l.avail_set_free,
                      onPressed: busy ? null : () => onFree(v),
                    ),
                  _Action(
                    icon: Icons.remove_circle_outline,
                    label: l.avail_set_not,
                    onPressed: busy ? null : () => onNotAvailable(v),
                  ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _Action extends StatelessWidget {
  const _Action({
    required this.icon,
    required this.label,
    required this.onPressed,
  });

  final IconData icon;
  final String label;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) => ConstrainedBox(
    constraints: const BoxConstraints(minHeight: 56, minWidth: 140),
    child: FilledButton.tonal(
      onPressed: onPressed,
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 24),
          const SizedBox(width: 8),
          Flexible(child: Text(label, textAlign: TextAlign.center)),
        ],
      ),
    ),
  );
}
