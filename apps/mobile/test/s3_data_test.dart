// Data layer of the S3 features: outbox submit, cached lists, PIN cache,
// fleet status, enquiry post and notification routing.
import 'dart:convert';

import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/data/outbox_submitter.dart';
import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/db/outbox_repository.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/network/dio_client.dart';
import 'package:atol_mobile/core/storage/token_store.dart';
import 'package:atol_mobile/features/enquiries/data/enquiry_repository.dart';
import 'package:atol_mobile/features/fleet/data/fleet_repository.dart';
import 'package:atol_mobile/features/fleet/domain/fleet_vehicle.dart';
import 'package:atol_mobile/features/geo/data/pin_repository.dart';
import 'package:atol_mobile/features/notifications/domain/notification_router.dart';
import 'package:atol_mobile/features/requirements/data/vendor_requirements_repository.dart';
import 'package:atol_mobile/features/team_requirements/data/team_requirements_repository.dart';
import 'package:dio/dio.dart';
import 'package:drift/drift.dart' show driftRuntimeOptions;
import 'package:flutter_test/flutter_test.dart';

import 'helpers/fake_api.dart';

class _Env {
  _Env(ApiHandler handler) {
    adapter = FakeAdapter(handler);
    dio = createApiDio(
      baseUrl: 'http://api.test',
      flavorKey: 'team',
      appVersion: '0.1.0',
      tokenStore: MemoryTokenStore()
        ..access = 'a'
        ..refresh = 'r',
      languageCode: () => 'en',
      onSessionExpired: () {},
      adapter: adapter,
    );
    db = AppDatabase.memory();
    outbox = OutboxRepository(db);
    cache = JsonCacheStore(db);
    submitter = OutboxSubmitter(outbox: outbox, dio: dio);
  }

  late final FakeAdapter adapter;
  late final Dio dio;
  late final AppDatabase db;
  late final OutboxRepository outbox;
  late final JsonCacheStore cache;
  late final OutboxSubmitter submitter;

  VendorRequirementsRepository get vendor => VendorRequirementsRepository(
    dio: dio,
    cache: cache,
    submitter: submitter,
  );
}

ResponseBody _offline(RequestOptions o) =>
    throw DioException.connectionError(requestOptions: o, reason: 'off');

const Map<String, Object> _listBody = {
  'data': [
    {
      'kind': 'PLACEMENT',
      'id': 'p1',
      'number': 'PL-1042',
      'status': 'POSTED',
      'statusLabel': 'भेजा गया',
      'priority': 'URGENT',
      'totalQty': 2,
      'loadingAt': '2026-12-05T04:30:00.000Z',
      'quoteDeadlineAt': '2026-12-04T10:00:00.000Z',
      'vehicleType': '32 ft MXL',
      'route': {'id': 'r1', 'origin': 'मुंबई', 'destination': 'दिल्ली'},
      'opened': false,
    },
    {
      'kind': 'ENQUIRY',
      'id': 'e1',
      'number': 'EN-2081',
      'status': 'QUOTING',
      'priority': 'NORMAL',
      'totalQty': 3,
      'lines': [
        {
          'lineNo': 1,
          'qty': 2,
          'vehicleType': '20 ft',
          'route': {'origin': 'पुणे', 'destination': 'सूरत'},
        },
        {
          'lineNo': 2,
          'qty': 1,
          'vehicleType': '20 ft',
          'route': {'origin': 'पुणे', 'destination': 'जयपुर'},
        },
      ],
    },
  ],
  'meta': {'page': 1, 'pageSize': 50, 'total': 2, 'totalPages': 1},
};

void main() {
  driftRuntimeOptions.dontWarnAboutMultipleDatabases = true;
  group('OutboxSubmitter', () {
    test('sent when the API answers', () async {
      final e = _Env((o) => jsonResponse(200, {'ok': true}));
      final r = await e.submitter.submit(
        method: 'PATCH',
        path: '/x',
        body: {'a': 1},
      );
      expect(r.sent, isTrue);
      expect(await e.outbox.pending(), isEmpty);
      expect(e.adapter.requests.single.headers['Idempotency-Key'], isNotNull);
    });

    test('queued ("not sent") while offline, kept in the outbox', () async {
      final e = _Env(_offline);
      final r = await e.submitter.submit(method: 'POST', path: '/x');
      expect(r.queued, isTrue);
      final pending = await e.outbox.pending();
      expect(pending.single.id, r.entryId);
    });

    test('a business rejection is reported and not kept', () async {
      final e = _Env(
        (o) => jsonResponse(422, {'code': 'MISSING_VEHICLE_DETAILS'}),
      );
      final r = await e.submitter.submit(method: 'POST', path: '/x');
      expect(r.rejected, isTrue);
      expect(r.code, 'MISSING_VEHICLE_DETAILS');
      expect(await e.outbox.pending(), isEmpty);
      expect(await e.outbox.failed(), isEmpty);
    });
  });

  group('partner requirements', () {
    test('list is parsed, then served from the cache when offline', () async {
      var offline = false;
      final e = _Env(
        (o) => offline ? _offline(o) : jsonResponse(200, _listBody),
      );
      final first = await e.vendor.list();
      expect(first.fromCache, isFalse);
      expect(first.value, hasLength(2));
      final p = first.value.first;
      expect(p.number, 'PL-1042');
      expect(p.status, 'posted');
      expect(p.first!.origin, 'मुंबई');
      expect(p.opened, isFalse);
      final enquiry = first.value.last;
      expect(enquiry.isEnquiry, isTrue);
      expect(enquiry.lines, hasLength(2));
      expect(e.adapter.requests.single.queryParameters['open'], true);

      offline = true;
      final second = await e.vendor.list();
      expect(second.fromCache, isTrue);
      expect(second.updatedAt, isNotNull);
      expect(second.value.map((r) => r.id), ['p1', 'e1']);
    });

    test('offline with nothing saved is an error state', () async {
      final e = _Env(_offline);
      expect(e.vendor.list(), throwsA(isA<NetworkFailure>()));
    });

    test('detail shows only my allocations with my agreed rate', () async {
      final e = _Env(
        (o) => jsonResponse(200, {
          'kind': 'PLACEMENT',
          'id': 'p1',
          'number': 'PL-1042',
          'status': 'PARTIALLY_PLACED',
          'priority': 'NORMAL',
          'qtyRequired': 2,
          'vehicleType': '32 ft MXL',
          'route': {'origin': 'Mumbai', 'destination': 'Delhi'},
          'myAllocations': [
            {
              'lineNo': 1,
              'status': 'SELECTED',
              'ratePaise': 8500000,
              'detailsReceived': false,
            },
          ],
        }),
      );
      final d = (await e.vendor.detail('placement', 'p1')).value;
      expect(d.myAllocations.single.ratePaise, 8500000);
      expect(d.myAllocations.single.needsDetails, isTrue);
      expect(d.lines.single.destination, 'Delhi');
      expect(
        e.adapter.requests.single.path,
        '/vendor/requirements/placement/p1',
      );
    });

    test('add vehicle PATCHes the line; offline it is queued', () async {
      var offline = true;
      final e = _Env(
        (o) => offline ? _offline(o) : jsonResponse(200, {'ok': true}),
      );
      final queued = await e.vendor.addVehicle(
        placementId: 'p1',
        lineNo: 2,
        vehicleRegNo: 'MH04AB1234',
        driverName: 'Ramesh',
        driverMobile: '9876543210',
      );
      expect(queued.queued, isTrue);
      final entry = (await e.outbox.pending()).single;
      expect(entry.method, 'PATCH');
      expect(entry.path, '/vendor/requirements/placement/p1/allocations/2');
      expect(jsonDecode(entry.body!), {
        'vehicleRegNo': 'MH04AB1234',
        'driverName': 'Ramesh',
        'driverMobile': '9876543210',
      });

      // Back online: flushing sends it with the same idempotency key.
      offline = false;
      await e.outbox.flush(e.dio);
      expect(await e.outbox.pending(), isEmpty);
      expect(
        e.adapter.requests.last.headers['Idempotency-Key'],
        entry.idempotencyKey,
      );
    });

    test('decline POSTs to the decline path', () async {
      final e = _Env((o) => jsonResponse(200, {'ok': true}));
      final r = await e.vendor.decline(placementId: 'p1', lineNo: 1);
      expect(r.sent, isTrue);
      final req = e.adapter.requests.single;
      expect(req.method, 'POST');
      expect(
        req.path,
        '/vendor/requirements/placement/p1/allocations/1/decline',
      );
    });

    test(
      'a rejected earlier try is dropped before the corrected one',
      () async {
        var reject = true;
        final e = _Env(
          (o) => reject
              ? jsonResponse(422, {'code': 'VALIDATION_FAILED'})
              : jsonResponse(200, {'ok': true}),
        );
        final path = VendorRequirementsRepository.linePath('p1', 1);
        // A failed entry left by a background flush.
        final old = await e.outbox.enqueue(method: 'PATCH', path: path);
        await e.outbox.markFailed(
          old.id,
          error: 'MISSING_VEHICLE_DETAILS',
          permanent: true,
        );
        reject = false;
        await e.vendor.addVehicle(
          placementId: 'p1',
          lineNo: 1,
          vehicleRegNo: 'MH04AB1234',
          driverName: 'Ramesh',
          driverMobile: '9876543210',
        );
        expect(await e.outbox.failed(), isEmpty);
      },
    );
  });

  group('team requirements', () {
    test('merges placements and enquiries, newest first', () async {
      final e = _Env((o) {
        if (o.path == '/enquiries') {
          return jsonResponse(200, {
            'data': [
              {
                'id': 'e1',
                'number': 'EN-1',
                'status': 'POSTED',
                'totalQty': 1,
                'createdAt': '2026-12-02T00:00:00.000Z',
                'client': {'name': 'Tata'},
                'enquiryLines': [
                  {
                    'qty': 1,
                    'vehicleType': {'name': '20 ft'},
                    'route': {
                      'origin': {'name': 'Pune'},
                      'destination': {'name': 'Surat'},
                    },
                  },
                ],
              },
            ],
          });
        }
        return jsonResponse(200, {
          'data': [
            {
              'id': 'p1',
              'number': 'PL-1',
              'status': 'POSTED',
              'qtyRequired': 2,
              'createdAt': '2026-12-03T00:00:00.000Z',
              'vehicleType': {'name': '32 ft'},
              'route': {
                'origin': {'name': 'Mumbai'},
                'destination': {'name': 'Delhi'},
              },
            },
          ],
        });
      });
      final repo = TeamRequirementsRepository(dio: e.dio, cache: e.cache);
      final r = await repo.all();
      expect(r.items.map((i) => i.number), ['PL-1', 'EN-1']);
      expect(r.partialFailure, isFalse);
      expect(r.items.last.client, 'Tata');
    });

    test('one list failing still shows the other', () async {
      final e = _Env((o) {
        if (o.path == '/placements') {
          return jsonResponse(500, {'code': 'INTERNAL_ERROR'});
        }
        return jsonResponse(200, {'data': <Object>[]});
      });
      final r = await TeamRequirementsRepository(
        dio: e.dio,
        cache: e.cache,
      ).all();
      expect(r.partialFailure, isTrue);
    });
  });

  group('fleet', () {
    test('board parses; status change posts the API status value', () async {
      final e = _Env((o) {
        if (o.method == 'GET') {
          return jsonResponse(200, {
            'data': [
              {
                'id': 'v1',
                'regNo': 'MH04AB1234',
                'vehicleType': {'name': '32 ft'},
                'effectiveStatus': 'ON_TRIP',
                'stale': true,
              },
            ],
          });
        }
        return jsonResponse(200, {'ok': true});
      });
      final repo = FleetRepository(
        dio: e.dio,
        cache: e.cache,
        submitter: e.submitter,
      );
      final board = await repo.board();
      expect(board.value.single.status, FleetStatus.onTrip);
      expect(board.value.single.stale, isTrue);
      final r = await repo.setStatus('v1', FleetStatus.available);
      expect(r.sent, isTrue);
      final req = e.adapter.requests.last;
      expect(req.path, '/fleet/own/v1/status');
      expect(req.data, {'status': 'AVAILABLE'});
      expect(FleetRepository.vehicleIdOf('/fleet/own/v1/status'), 'v1');
      expect(FleetRepository.vehicleIdOf('/other'), isNull);
    });

    test('offline change waits in the outbox', () async {
      final e = _Env(_offline);
      final repo = FleetRepository(
        dio: e.dio,
        cache: e.cache,
        submitter: e.submitter,
      );
      final r = await repo.setStatus('v1', FleetStatus.maintenance);
      expect(r.queued, isTrue);
      expect((await e.outbox.pending()).single.path, '/fleet/own/v1/status');
    });
  });

  group('PIN cache (ATOL-325)', () {
    const body = {
      'data': {
        'pin': '400001',
        'city': 'Mumbai',
        'district': 'Mumbai',
        'state': 'Maharashtra',
        'locationId': 'loc1',
        'lat': 18.9,
        'lng': 72.8,
        'offices': <Object>[],
      },
    };

    test('a PIN seen once also works offline', () async {
      var offline = false;
      final e = _Env((o) => offline ? _offline(o) : jsonResponse(200, body));
      final repo = PinRepository(dio: e.dio, db: e.db);
      final first = await repo.lookup('400001');
      expect(first.city, 'Mumbai');
      expect(first.fromCache, isFalse);
      expect(e.adapter.requests.single.path, '/geo/pin/400001');

      offline = true;
      final again = await repo.lookup('400001');
      expect(again.fromCache, isTrue);
      expect(again.state, 'Maharashtra');
      expect(again.locationId, 'loc1');
      expect(e.adapter.requests, hasLength(1));
    });

    test(
      'unknown PIN offline is a network failure; unknown online is 404',
      () async {
        final off = _Env(_offline);
        expect(
          PinRepository(dio: off.dio, db: off.db).lookup('110001'),
          throwsA(isA<NetworkFailure>()),
        );
        final on = _Env((o) => jsonResponse(404, {'code': 'PIN_NOT_FOUND'}));
        await expectLater(
          PinRepository(dio: on.dio, db: on.db).lookup('999999'),
          throwsA(
            isA<ClientFailure>().having((f) => f.code, 'code', 'PIN_NOT_FOUND'),
          ),
        );
      },
    );

    test('PIN format', () {
      expect(PinRepository.isValid('400001'), isTrue);
      expect(PinRepository.isValid('012345'), isFalse);
      expect(PinRepository.isValid('4000'), isFalse);
    });
  });

  group('enquiry quick post', () {
    test('create sends one line and the Idempotency-Key, then post', () async {
      final e = _Env((o) {
        if (o.path == '/enquiries') {
          return jsonResponse(201, {
            'data': {'id': 'e1', 'number': 'EN-2081', 'version': 1},
          });
        }
        return jsonResponse(200, {'ok': true});
      });
      final repo = EnquiryRepository(e.dio);
      final c = await repo.create(
        idempotencyKey: 'key-1',
        clientId: 'c1',
        routeId: 'r1',
        vehicleTypeId: 'vt1',
        qty: 2,
        loadingAt: DateTime.utc(2026, 12, 5, 4),
        remarks: ' urgent ',
      );
      expect(c.number, 'EN-2081');
      final req = e.adapter.requests.single;
      expect(req.headers['Idempotency-Key'], 'key-1');
      final body = req.data as Map<String, dynamic>;
      expect(body['type'], 'MULTIPLE');
      expect(body['remarks'], 'urgent');
      expect((body['lines'] as List).single, {
        'routeId': 'r1',
        'vehicleTypeId': 'vt1',
        'qty': 2,
        'loadingAt': '2026-12-05T04:00:00.000Z',
      });
      await repo.post(c.id, version: c.version);
      expect(e.adapter.requests.last.path, '/enquiries/e1/post');
      expect(e.adapter.requests.last.data, {'version': 1});
    });

    test('a single vehicle is a SINGLE enquiry', () async {
      final e = _Env(
        (o) => jsonResponse(201, {
          'data': {'id': 'e1', 'number': 'EN-1', 'version': 1},
        }),
      );
      await EnquiryRepository(e.dio).create(
        idempotencyKey: 'k',
        clientId: 'c',
        routeId: 'r',
        vehicleTypeId: 'v',
        qty: 1,
        loadingAt: DateTime.utc(2026, 12, 5),
      );
      final body = e.adapter.requests.single.data as Map;
      expect(body['type'], 'SINGLE');
    });

    test('route resolve and confirmation with warning params', () async {
      final e = _Env((o) {
        if (o.path == '/routes/resolve') {
          return jsonResponse(200, {'id': 'route1', 'created': true});
        }
        return jsonResponse(409, {
          'code': 'CONFIRMATION_REQUIRED',
          'params': {
            'warnings': ['DUPLICATE'],
            'duplicates': ['EN-2026-0007'],
          },
        });
      });
      final repo = EnquiryRepository(e.dio);
      expect(await repo.resolveRoute('a', 'b'), 'route1');
      expect(e.adapter.requests.single.data, {
        'originId': 'a',
        'destinationId': 'b',
      });
      try {
        await repo.post('e1');
        fail('should throw');
      } on Failure catch (f) {
        expect(needsConfirmation(f), isTrue);
        expect(f.paramList('duplicates'), ['EN-2026-0007']);
        expect(f.paramList('warnings'), ['DUPLICATE']);
      }
    });
  });

  group('notification deep links (ATOL-324)', () {
    test('partner opens the requirement detail', () {
      expect(
        NotificationRouter.pathFor({
          'type': 'requirement',
          'kind': 'placement',
          'id': 'a1b2-c3',
        }, Flavor.partner),
        '/requirements/placement/a1b2-c3',
      );
      expect(
        NotificationRouter.pathFor({
          'type': 'requirement',
          'kind': 'ENQUIRY',
          'id': 'e1',
        }, Flavor.partner),
        '/requirements/enquiry/e1',
      );
    });

    test('team opens its list, management home', () {
      final data = {'type': 'requirement', 'kind': 'enquiry', 'id': 'e1'};
      expect(NotificationRouter.pathFor(data, Flavor.team), '/requirements');
      expect(NotificationRouter.pathFor(data, Flavor.management), '/home');
    });

    test('malformed payloads open nothing', () {
      for (final data in <Map<String, Object?>>[
        {},
        {'type': 'chat', 'kind': 'enquiry', 'id': 'e1'},
        {'type': 'requirement', 'kind': 'vendor', 'id': 'e1'},
        {'type': 'requirement', 'kind': 'enquiry'},
        {'type': 'requirement', 'kind': 'enquiry', 'id': '../../etc'},
      ]) {
        expect(NotificationRouter.pathFor(data, Flavor.partner), isNull);
      }
    });
  });
}
