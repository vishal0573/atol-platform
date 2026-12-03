import 'package:atol_mobile/core/config/providers.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// DEMO data only. Replaced by the real requirements feature in a later
/// sprint; every screen showing it is labelled as demo.
@immutable
class DemoRequirement {
  const DemoRequirement({
    required this.from,
    required this.to,
    required this.vehicle,
    required this.rateRupees,
    required this.quoteBy,
    required this.status,
    this.notSent = false,
  });

  final String from;
  final String to;
  final String vehicle;
  final int rateRupees;
  final DateTime quoteBy;

  /// Placement status key from the master status table.
  final String status;

  /// A quote queued in the outbox that has not reached the server yet.
  final bool notSent;
}

/// Pretends to load from the API (shows the skeleton briefly).
final demoRequirementsProvider = FutureProvider<List<DemoRequirement>>((
  ref,
) async {
  await Future<void>.delayed(const Duration(milliseconds: 600));
  final base = DateTime.utc(2026, 12, 5, 10);
  return [
    DemoRequirement(
      from: 'Mumbai',
      to: 'Delhi',
      vehicle: '32 ft MXL',
      rateRupees: 125000,
      quoteBy: base,
      status: 'posted',
    ),
    DemoRequirement(
      from: 'Pune',
      to: 'Ahmedabad',
      vehicle: '20 ft',
      rateRupees: 48500,
      quoteBy: base.add(const Duration(days: 1)),
      status: 'quotes_received',
      notSent: true,
    ),
    DemoRequirement(
      from: 'Chennai',
      to: 'Bengaluru',
      vehicle: '14 ft',
      rateRupees: 22000,
      quoteBy: base.add(const Duration(days: 2)),
      status: 'fully_placed',
    ),
  ];
});

/// Count of queued-but-unsent writes (drives the pending banner).
final unsentCountProvider = StreamProvider<int>(
  (ref) => ref.watch(outboxRepositoryProvider).watchUnsentCount(),
);
