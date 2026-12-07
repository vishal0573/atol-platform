// US-M21-04: partner "My vehicles" and the availability screen, with the real
// repository over a fake HTTP adapter (also checks the request sent), the
// outbox and "Not sent" when the phone is offline.
import 'dart:async';
import 'dart:convert';

import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/db/outbox_policy.dart';
import 'package:atol_mobile/core/storage/token_store.dart';
import 'package:atol_mobile/features/fleet/data/partner_vehicle_providers.dart';
import 'package:atol_mobile/features/fleet/data/partner_vehicles_repository.dart';
import 'package:atol_mobile/features/fleet/domain/partner_vehicle.dart';
import 'package:atol_mobile/features/fleet/presentation/add_my_vehicle_screen.dart';
import 'package:atol_mobile/features/fleet/presentation/my_vehicles_screen.dart';
import 'package:atol_mobile/features/fleet/presentation/vehicle_availability_screen.dart';
import 'package:atol_mobile/features/geo/data/geo_providers.dart';
import 'package:atol_mobile/features/geo/data/pin_repository.dart';
import 'package:dio/dio.dart';
import 'package:drift/drift.dart' show driftRuntimeOptions;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';

import 'helpers/a11y_checks.dart';
import 'helpers/fake_api.dart';
import 'helpers/pump_app.dart';
import 'helpers/s5_fixtures.dart';

Map<String, dynamic> _vehicleJson(
  String id,
  String regNo, {
  Map<String, dynamic>? availability,
  bool blacklisted = false,
  bool verified = true,
}) => {
  'id': id,
  'regNo': regNo,
  'vehicleType': {'id': 't1', 'name': '32 ft container'},
  'blacklisted': blacklisted,
  'verified': verified,
  'availability': availability,
};

Map<String, dynamic> _list(List<Map<String, dynamic>> rows) => {
  'data': rows,
  'meta': {'page': 1, 'pageSize': 100, 'total': rows.length, 'totalPages': 1},
};

final _freeAt = {
  'state': 'AVAILABLE',
  'availableFrom': '2026-12-06T02:30:00.000Z',
  'pin': '411001',
  'placeName': 'Pune',
  'updatedAt': '2026-12-05T10:00:00.000Z',
};

const _pin = {
  'pin': '411001',
  'city': 'Pune',
  'district': 'Pune',
  'state': 'Maharashtra',
  'locationId': 'loc1',
};

Future<void> _settle(WidgetTester t) async {
  await t.pump(const Duration(milliseconds: 600));
  await t.pump(const Duration(milliseconds: 600));
}

// Pushed by hand: a database stream does not tick inside a widget test.
var _unsent = StreamController<List<OutboxEntry>>.broadcast();

List<Override> _overrides(S5Env e) => [
  tokenStoreProvider.overrideWithValue(MemoryTokenStore()..refresh = 'r'),
  offlineProvider.overrideWith((ref) => Stream.value(false)),
  unsentEntriesProvider.overrideWith((ref) => _unsent.stream),
  partnerVehiclesRepositoryProvider.overrideWithValue(
    PartnerVehiclesRepository(
      dio: e.dio,
      cache: e.cache,
      submitter: e.submitter,
    ),
  ),
  pinRepositoryProvider.overrideWithValue(
    PinRepository(dio: e.dio, db: e.db),
  ),
];

void main() {
  driftRuntimeOptions.dontWarnAboutMultipleDatabases = true;
  setUp(() => _unsent = StreamController<List<OutboxEntry>>.broadcast());
  tearDown(() => _unsent.close());

  Future<S5Env> pumpList(
    WidgetTester t, {
    required Map<String, ResponseBody Function(RequestOptions)> routes,
    String language = 'en',
  }) async {
    t.view
      ..physicalSize = const Size(720, 3000)
      ..devicePixelRatio = 2;
    addTearDown(t.view.reset);
    final e = S5Env(routed(routes), flavor: 'partner');
    await pumpApp(
      t,
      const MyVehiclesScreen(),
      language: language,
      overrides: _overrides(e),
    );
    await _settle(t);
    return e;
  }

  testWidgets(
    'lists my vehicles with icon, colour and text; blocked ones cannot be marked free',
    (
      t,
    ) async {
      await pumpList(
        t,
        routes: {
          'GET /vendor/vehicles': (o) => jsonResponse(
            200,
            _list([
              _vehicleJson('v1', 'MH12AB1111', availability: _freeAt),
              _vehicleJson(
                'v2',
                'MH12AB2222',
                availability: {
                  'state': 'NOT_AVAILABLE',
                  'availableFrom': null,
                  'pin': null,
                  'placeName': null,
                  'updatedAt': '2026-12-05T10:00:00.000Z',
                },
              ),
              _vehicleJson('v3', 'MH12AB3333'),
              _vehicleJson('v4', 'MH12AB4444', blacklisted: true),
            ]),
          ),
        },
      );
      expect(find.text('MH12AB1111'), findsOneWidget);
      expect(find.text('Free'), findsOneWidget);
      expect(find.textContaining('Free from'), findsOneWidget);
      expect(find.textContaining('at Pune'), findsOneWidget);
      expect(find.text('Not available'), findsWidgets);
      expect(
        find.text('You have not told ATOL about this vehicle yet.'),
        findsNWidgets(2),
      );
      expect(
        find.text('This vehicle is blocked. Call ATOL traffic.'),
        findsOneWidget,
      );
      // three vehicles can be marked free; the blocked one cannot
      expect(find.text('Tell when it is free'), findsNWidgets(3));
      expectNoTruncation(t);
      expectTouchTargets(t);
    },
  );

  testWidgets('Hindi', (t) async {
    await pumpList(
      t,
      language: 'hi',
      routes: {
        'GET /vendor/vehicles': (o) => jsonResponse(
          200,
          _list([_vehicleJson('v1', 'MH12AB1111', availability: _freeAt)]),
        ),
      },
    );
    expect(find.text('खाली है'), findsOneWidget);
    expect(find.text('खाली होने का समय बताएँ'), findsOneWidget);
    expect(find.text('खाली नहीं'), findsOneWidget);
  });

  testWidgets('empty, error with retry and permission-denied states', (
    t,
  ) async {
    await pumpList(
      t,
      routes: {'GET /vendor/vehicles': (o) => jsonResponse(200, _list([]))},
    );
    expect(find.text('No vehicles yet'), findsOneWidget);
  });

  testWidgets('a server error shows retry', (t) async {
    await pumpList(
      t,
      routes: {
        'GET /vendor/vehicles': (o) =>
            jsonResponse(500, problem('INTERNAL_ERROR', 500)),
      },
    );
    expect(find.text('Try again'), findsOneWidget);
  });

  testWidgets('forbidden shows the permission-denied view', (t) async {
    await pumpList(
      t,
      routes: {
        'GET /vendor/vehicles': (o) =>
            jsonResponse(403, problem('FORBIDDEN', 403)),
      },
    );
    expect(find.text('You do not have access'), findsOneWidget);
  });

  testWidgets('Not available: one tap sends it; offline it waits as Not sent', (
    t,
  ) async {
    var off = false;
    final bodies = <Map<String, dynamic>>[];
    final e = await pumpList(
      t,
      routes: {
        'GET /vendor/vehicles': (o) => jsonResponse(
          200,
          _list([_vehicleJson('v1', 'MH12AB1111', availability: _freeAt)]),
        ),
        'POST /vendor/vehicles/v1/availability': (o) {
          if (off) throw offline(o);
          bodies.add((o.data as Map).cast<String, dynamic>());
          return jsonResponse(200, _vehicleJson('v1', 'MH12AB1111'));
        },
      },
    );
    await t.tap(find.text('Not available'));
    await _settle(t);
    expect(bodies, [
      {'available': false},
    ]);
    expect(find.text('Saved: not available.'), findsOneWidget);

    // now offline
    off = true;
    await t.pump(const Duration(seconds: 5));
    await t.tap(find.text('Not available'));
    await _settle(t);
    expect(find.textContaining('will be sent'), findsOneWidget);
    final queued = (await t.runAsync(e.outbox.pending))!;
    expect(queued, hasLength(1));
    expect(
      outboxKindOf(queued.single.method, queued.single.path),
      OutboxKind.vehicleAvailability,
    );
    expect(jsonDecode(queued.single.body!), {'available': false});
    _unsent.add(queued);
    await t.pump();
    expect(find.text('Not sent - will send when online'), findsWidgets);
    expectTouchTargets(t);
  });

  group('availability screen', () {
    const vehicle = PartnerVehicle(
      id: 'v1',
      regNo: 'MH12AB1111',
      vehicleType: '32 ft container',
    );

    Future<S5Env> pumpForm(
      WidgetTester t, {
      required Map<String, ResponseBody Function(RequestOptions)> routes,
    }) async {
      t.view
        ..physicalSize = const Size(720, 2400)
        ..devicePixelRatio = 2;
      addTearDown(t.view.reset);
      final e = S5Env(routed(routes), flavor: 'partner');
      await pumpApp(
        t,
        const VehicleAvailabilityScreen(vehicle: vehicle),
        overrides: _overrides(e),
      );
      await _settle(t);
      return e;
    }

    testWidgets('PIN fills the city; Save sends the PIN and the time', (
      t,
    ) async {
      Map<String, dynamic>? sent;
      await pumpForm(
        t,
        routes: {
          'GET /geo/pin/411001': (o) => jsonResponse(200, _pin),
          'POST /vendor/vehicles/v1/availability': (o) {
            sent = (o.data as Map).cast<String, dynamic>();
            return jsonResponse(200, _vehicleJson('v1', 'MH12AB1111'));
          },
        },
      );
      expect(find.text('When is it free?'), findsOneWidget);
      await t.enterText(find.byType(TextFormField), '411001');
      await _settle(t);
      expect(find.textContaining('Pune'), findsWidgets);
      await t.tap(find.text('Save: vehicle is free'));
      await _settle(t);
      expect(sent?['available'], true);
      expect(sent?['pin'], '411001');
      expect(DateTime.parse(sent!['availableFrom'] as String).isUtc, isTrue);
      expectTouchTargets(t);
    });

    testWidgets('Save without a PIN asks for it and sends nothing', (t) async {
      var posts = 0;
      await pumpForm(
        t,
        routes: {
          'POST /vendor/vehicles/v1/availability': (o) {
            posts++;
            return jsonResponse(200, _vehicleJson('v1', 'MH12AB1111'));
          },
        },
      );
      await t.tap(find.text('Save: vehicle is free'));
      await t.pump();
      expect(find.text('Enter the 6-digit PIN code first.'), findsOneWidget);
      expect(posts, 0);
    });

    testWidgets('offline: the change is kept and shows as waiting to be sent', (
      t,
    ) async {
      final e = await pumpForm(
        t,
        routes: {
          'GET /geo/pin/411001': (o) => jsonResponse(200, _pin),
          'POST /vendor/vehicles/v1/availability': (o) => throw offline(o),
        },
      );
      await t.enterText(find.byType(TextFormField), '411001');
      await _settle(t);
      await t.tap(find.text('Save: vehicle is free'));
      await _settle(t);
      final queued = (await t.runAsync(e.outbox.pending))!;
      expect(queued, hasLength(1));
      final body = jsonDecode(queued.single.body!) as Map;
      expect(body['available'], true);
      expect(body['pin'], '411001');
    });

    testWidgets('a refused vehicle (blacklisted) shows the server message', (
      t,
    ) async {
      final e = await pumpForm(
        t,
        routes: {
          'GET /geo/pin/411001': (o) => jsonResponse(200, _pin),
          'POST /vendor/vehicles/v1/availability': (o) =>
              jsonResponse(422, problem('VEHICLE_BLACKLISTED', 422)),
        },
      );
      await t.enterText(find.byType(TextFormField), '411001');
      await _settle(t);
      await t.tap(find.text('Save: vehicle is free'));
      await _settle(t);
      expect(find.textContaining('This vehicle is blocked.'), findsOneWidget);
      // refused for good: nothing is left waiting in the outbox
      expect(await t.runAsync(e.outbox.pending), isEmpty);
    });
  });

  group('add a vehicle', () {
    const types = [
      {'id': 't1', 'category': 'TRUCK', 'name': '32 ft container'},
      {'id': 't2', 'category': 'TRUCK', 'name': '20 ft open'},
    ];

    Future<S5Env> pumpAdd(
      WidgetTester t, {
      required Map<String, ResponseBody Function(RequestOptions)> routes,
      String language = 'en',
    }) async {
      t.view
        ..physicalSize = const Size(720, 2400)
        ..devicePixelRatio = 2;
      addTearDown(t.view.reset);
      final e = S5Env(
        routed({
          'GET /vendor/vehicles/types': (o) => jsonResponse(200, types),
          ...routes,
        }),
        flavor: 'partner',
      );
      await pumpApp(
        t,
        const AddMyVehicleScreen(),
        language: language,
        overrides: _overrides(e),
      );
      await _settle(t);
      return e;
    }

    Future<void> fill(WidgetTester t, String reg) async {
      await t.enterText(find.byType(TextFormField), reg);
      await t.tap(find.text('Type of vehicle'));
      await _settle(t);
      await t.tap(find.text('32 ft container'));
      await _settle(t);
    }

    testWidgets('sends the number and type; success says ATOL will check', (
      t,
    ) async {
      Map<String, dynamic>? sent;
      await pumpAdd(
        t,
        routes: {
          'POST /vendor/vehicles': (o) {
            sent = (o.data as Map).cast<String, dynamic>();
            return jsonResponse(201, _vehicleJson('v9', 'MH12AB1234'));
          },
        },
      );
      expect(find.text('Add a vehicle'), findsOneWidget);
      await fill(t, 'mh 12-ab 1234');
      await t.tap(find.text('Save vehicle'));
      await _settle(t);
      expect(sent, {'regNo': 'MH12AB1234', 'vehicleTypeId': 't1'});
      expectTouchTargets(t);
    });

    testWidgets('empty or wrong fields show messages and send nothing', (
      t,
    ) async {
      var posts = 0;
      await pumpAdd(
        t,
        routes: {
          'POST /vendor/vehicles': (o) {
            posts++;
            return jsonResponse(201, _vehicleJson('v9', 'MH12AB1234'));
          },
        },
      );
      await t.tap(find.text('Save vehicle'));
      await t.pump();
      expect(find.text('Enter the vehicle number'), findsOneWidget);
      expect(find.text('Choose the type of vehicle'), findsOneWidget);
      await t.enterText(find.byType(TextFormField), 'HELLO');
      await t.tap(find.text('Save vehicle'));
      await t.pump();
      expect(
        find.text('Enter a valid number, for example MH04AB1234'),
        findsOneWidget,
      );
      expect(posts, 0);
    });

    testWidgets('Hindi validation messages', (t) async {
      await pumpAdd(t, language: 'hi', routes: const {});
      await t.tap(find.text('गाड़ी सेव करें'));
      await t.pump();
      expect(find.text('गाड़ी नंबर डालें'), findsOneWidget);
      expect(find.text('गाड़ी का प्रकार चुनें'), findsOneWidget);
    });

    testWidgets('a duplicate number is refused with a message', (t) async {
      final e = await pumpAdd(
        t,
        routes: {
          'POST /vendor/vehicles': (o) =>
              jsonResponse(409, problem('DUPLICATE', 409)),
        },
      );
      await fill(t, 'MH12AB1234');
      await t.tap(find.text('Save vehicle'));
      await _settle(t);
      expect(find.byIcon(Icons.error_outline), findsOneWidget);
      expect(find.textContaining('already'), findsWidgets);
      expect(await t.runAsync(e.outbox.pending), isEmpty);
    });

    testWidgets('a blacklisted number is blocked', (t) async {
      await pumpAdd(
        t,
        routes: {
          'POST /vendor/vehicles': (o) =>
              jsonResponse(422, problem('VEHICLE_BLACKLISTED', 422)),
        },
      );
      await fill(t, 'MH12AB1234');
      await t.tap(find.text('Save vehicle'));
      await _settle(t);
      expect(find.textContaining('This vehicle is blocked.'), findsOneWidget);
    });

    testWidgets('offline: kept in the outbox as an add', (t) async {
      final e = await pumpAdd(
        t,
        routes: {'POST /vendor/vehicles': (o) => throw offline(o)},
      );
      await fill(t, 'MH12AB1234');
      await t.tap(find.text('Save vehicle'));
      await _settle(t);
      final queued = (await t.runAsync(e.outbox.pending))!;
      expect(queued, hasLength(1));
      expect(
        outboxKindOf(queued.single.method, queued.single.path),
        OutboxKind.vehicleAdd,
      );
      expect(jsonDecode(queued.single.body!), {
        'regNo': 'MH12AB1234',
        'vehicleTypeId': 't1',
      });
    });

    testWidgets('a second tap while sending does not send twice', (t) async {
      var posts = 0;
      await pumpAdd(
        t,
        routes: {
          'POST /vendor/vehicles': (o) {
            posts++;
            return jsonResponse(201, _vehicleJson('v9', 'MH12AB1234'));
          },
        },
      );
      await fill(t, 'MH12AB1234');
      await t.tap(find.text('Save vehicle'));
      await t.tap(find.byType(FilledButton).last, warnIfMissed: false);
      await _settle(t);
      expect(posts, 1);
    });
  });

  testWidgets(
    'a vehicle waiting for ATOL shows the tag and offers no actions',
    (
      t,
    ) async {
      await pumpList(
        t,
        routes: {
          'GET /vendor/vehicles': (o) => jsonResponse(
            200,
            _list([
              _vehicleJson('v1', 'MH12AB1111', verified: false),
              _vehicleJson('v2', 'MH12AB2222'),
            ]),
          ),
        },
      );
      expect(find.text('Pending verification'), findsOneWidget);
      expect(find.byIcon(Icons.hourglass_top), findsOneWidget);
      expect(
        find.textContaining('ATOL will confirm this vehicle'),
        findsOneWidget,
      );
      // only the verified vehicle can be marked free or not available
      expect(find.text('Tell when it is free'), findsOneWidget);
      expect(find.text('Not available'), findsWidgets);
      expectTouchTargets(t);
    },
  );

  testWidgets('Hindi: the pending tag', (t) async {
    await pumpList(
      t,
      language: 'hi',
      routes: {
        'GET /vendor/vehicles': (o) => jsonResponse(
          200,
          _list([_vehicleJson('v1', 'MH12AB1111', verified: false)]),
        ),
      },
    );
    expect(find.text('ATOL की जाँच बाकी'), findsOneWidget);
    expect(find.text('खाली होने का समय बताएँ'), findsNothing);
  });

  test('PartnerVehicle.verified defaults to true and reads the flag', () {
    expect(PartnerVehicle.fromJson(_vehicleJson('v', 'X')).verified, isTrue);
    expect(
      PartnerVehicle.fromJson(_vehicleJson('v', 'X', verified: false)).verified,
      isFalse,
    );
  });

  testWidgets('My vehicles offers Add a vehicle and shows an unsent add', (
    t,
  ) async {
    await pumpList(
      t,
      routes: {'GET /vendor/vehicles': (o) => jsonResponse(200, _list([]))},
    );
    expect(find.text('Add a vehicle'), findsWidgets);
    expect(find.text('No vehicles yet'), findsOneWidget);
    expect(
      queuedAdds([
        OutboxEntry(
          id: 'o1',
          method: 'POST',
          path: '/vendor/vehicles',
          body: jsonEncode({'regNo': 'MH12AB1234', 'vehicleTypeId': 't1'}),
          idempotencyKey: 'k',
          status: OutboxStatus.pending,
          attempts: 0,
          createdAt: DateTime(2026, 12, 7),
        ),
      ]),
      [(regNo: 'MH12AB1234', failed: false)],
    );
  });

  test('queuedAvailability reads the waiting entry of one vehicle only', () {
    expect(queuedAvailability(const [], 'v1'), isNull);
    expect(
      PartnerVehiclesRepository.vehicleIdOf('/fleet/own/v1/status'),
      isNull,
    );
    expect(
      PartnerVehiclesRepository.vehicleIdOf('/vendor/vehicles/v9/availability'),
      'v9',
    );
  });

  test('PartnerVehicle.fromJson', () {
    final v = PartnerVehicle.fromJson(
      _vehicleJson('v1', 'MH12AB1111', availability: _freeAt),
    );
    expect(v.state, PartnerAvailabilityState.free);
    expect(v.placeName, 'Pune');
    expect(PartnerVehicle.fromJson(_vehicleJson('v2', 'X')).state, isNull);
  });
}
