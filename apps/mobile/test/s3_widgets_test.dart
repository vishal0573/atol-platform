// Test-only: fixtures are built at run time, so const does not apply.
// ignore_for_file: prefer_const_literals_to_create_immutables
import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/data/outbox_submitter.dart';
import 'package:atol_mobile/features/fleet/data/fleet_providers.dart';
import 'package:atol_mobile/features/fleet/data/fleet_repository.dart';
import 'package:atol_mobile/features/fleet/domain/fleet_vehicle.dart';
import 'package:atol_mobile/features/fleet/presentation/fleet_screen.dart';
import 'package:atol_mobile/features/requirements/data/requirements_providers.dart';
import 'package:atol_mobile/features/requirements/data/vendor_requirements_repository.dart';
import 'package:atol_mobile/features/requirements/presentation/add_vehicle_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mocktail/mocktail.dart';

import 'helpers/pump_app.dart';

class _VendorRepo extends Mock implements VendorRequirementsRepository {}

class _FleetRepo extends Mock implements FleetRepository {}

void main() {
  setUpAll(() async {
    registerFallbackValue(FleetStatus.available);
    await loadAppFonts();
  });

  testWidgets('add vehicle: validates, then sends normalised values', (
    t,
  ) async {
    final repo = _VendorRepo();
    when(
      () => repo.addVehicle(
        placementId: any(named: 'placementId'),
        lineNo: any(named: 'lineNo'),
        vehicleRegNo: any(named: 'vehicleRegNo'),
        driverName: any(named: 'driverName'),
        driverMobile: any(named: 'driverMobile'),
      ),
    ).thenAnswer((_) async => const SubmitResult(SubmitStatus.queued));
    await pumpApp(
      t,
      const AddVehicleScreen(placementId: 'p1', lineNo: 2),
      overrides: [vendorRequirementsRepositoryProvider.overrideWithValue(repo)],
    );

    await t.tap(find.text('Send details'));
    await t.pump();
    expect(find.text('Enter the vehicle number'), findsOneWidget);
    verifyNever(
      () => repo.addVehicle(
        placementId: any(named: 'placementId'),
        lineNo: any(named: 'lineNo'),
        vehicleRegNo: any(named: 'vehicleRegNo'),
        driverName: any(named: 'driverName'),
        driverMobile: any(named: 'driverMobile'),
      ),
    );

    final fields = find.byType(EditableText);
    await t.enterText(fields.at(0), 'mh 04 ab 1234');
    await t.enterText(fields.at(1), 'Ramesh');
    await t.enterText(fields.at(2), '98765 43210');
    await t.tap(find.text('Send details'));
    await t.pump();
    verify(
      () => repo.addVehicle(
        placementId: 'p1',
        lineNo: 2,
        vehicleRegNo: 'MH04AB1234',
        driverName: 'Ramesh',
        driverMobile: '9876543210',
      ),
    ).called(1);
  });

  testWidgets('fleet: one tap on the status button changes the status', (
    t,
  ) async {
    final repo = _FleetRepo();
    when(
      () => repo.setStatus(any(), any()),
    ).thenAnswer((_) async => const SubmitResult(SubmitStatus.queued));
    await pumpApp(
      t,
      const FleetScreen(),
      flavor: Flavor.team,
      overrides: [
        fleetRepositoryProvider.overrideWithValue(repo),
        fleetBoardProvider.overrideWith(
          (ref) async => Cached([
            FleetVehicle.fromJson({
              'id': 'v1',
              'regNo': 'MH04AB1234',
              'vehicleType': {'name': '32 ft'},
              'effectiveStatus': 'AVAILABLE',
            }),
          ]),
        ),
        unsentEntriesProvider.overrideWith((ref) => Stream.value(const [])),
        offlineProvider.overrideWith((ref) => Stream.value(false)),
      ],
    );
    await t.pump();
    await t.tap(find.text('Mark maintenance'));
    await t.pump();
    verify(() => repo.setStatus('v1', FleetStatus.maintenance)).called(1);
    // Shown at once, with the saved-for-later note.
    expect(find.text('Under maintenance'), findsOneWidget);
    expect(
      find.text('Saved. It will be sent when you are online.'),
      findsOneWidget,
    );
  });
}
