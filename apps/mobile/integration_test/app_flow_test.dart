// Fixtures are built at run time, so const does not apply.
// ignore_for_file: prefer_const_literals_to_create_immutables
// End-to-end flows on a device or emulator, with the real screens, router,
// database and outbox but a fake API (no server needed).
//
// Run: flutter test integration_test/app_flow_test.dart -d <device id>
// (see docs/runbooks/mobile-release.md).
import 'dart:convert';

import 'package:atol_mobile/app/app.dart';
import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/network/dio_client.dart';
import 'package:atol_mobile/core/storage/token_store.dart';
import 'package:atol_mobile/features/quotes/data/quotes_providers.dart';
import 'package:atol_mobile/features/quotes/domain/quote_models.dart';
import 'package:atol_mobile/features/quotes/presentation/quote_screen.dart';
import 'package:atol_mobile/features/requirements/data/requirements_providers.dart';
import 'package:atol_mobile/features/requirements/domain/vendor_requirement.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../test/helpers/fake_api.dart';
import '../test/helpers/pump_app.dart';

/// Fake API whose connection can be switched off (airplane mode).
class _Api {
  bool online = true;
  late final FakeAdapter adapter = FakeAdapter((o) {
    if (!online) {
      throw DioException.connectionError(requestOptions: o, reason: 'offline');
    }
    if (o.path == '/auth/login') {
      return jsonResponse(200, {
        'data': {
          'accessToken': 'access-1',
          'refreshToken': 'refresh-1',
          'user': {'name': 'Ramesh Kumar', 'mustChangePassword': false},
        },
      });
    }
    if (o.path == '/vendor/quotes' && o.method == 'POST') {
      return jsonResponse(201, {
        'data': {'id': 'q-new'},
      });
    }
    return jsonResponse(404, {'code': 'NOT_FOUND'});
  });

  Dio dio(String flavor, TokenStore tokens) => createApiDio(
    baseUrl: 'http://api.test',
    flavorKey: flavor,
    appVersion: '0.1.0',
    tokenStore: tokens,
    languageCode: () => 'en',
    onSessionExpired: () {},
    adapter: adapter,
  );
}

VendorRequirementDetail _placement() => VendorRequirementDetail.fromJson({
  'kind': 'PLACEMENT',
  'id': 'p1',
  'number': 'PL-1042',
  'status': 'POSTED',
  'priority': 'URGENT',
  'qtyRequired': 2,
  'loadingAt': '2026-12-05T04:30:00.000Z',
  'quoteDeadlineAt': '2026-12-04T10:00:00.000Z',
  'vehicleType': '32 ft MXL',
  'route': {'origin': 'Mumbai', 'destination': 'Delhi'},
});

QuoteContext _context() => QuoteContext.fromJson({
  'quotes': <Map<String, dynamic>>[],
  'open': true,
  'quoteDeadlineAt': '2026-12-04T10:00:00.000Z',
});

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('staff signs in with email and password', (t) async {
    SharedPreferences.setMockInitialValues({'language': 'en'});
    final prefs = await SharedPreferences.getInstance();
    final api = _Api();
    final tokens = MemoryTokenStore();
    final db = AppDatabase.memory();
    addTearDown(db.close);
    await t.pumpWidget(
      ProviderScope(
        retry: (_, _) => null,
        overrides: [
          flavorConfigProvider.overrideWithValue(
            const FlavorConfig(
              flavor: Flavor.team,
              apiBaseUrl: 'http://api.test',
              env: 'test',
            ),
          ),
          sharedPreferencesProvider.overrideWithValue(prefs),
          tokenStoreProvider.overrideWithValue(tokens),
          databaseProvider.overrideWithValue(db),
          dioProvider.overrideWithValue(api.dio('team', tokens)),
          offlineProvider.overrideWith((ref) => Stream.value(false)),
        ],
        child: const AtolApp(),
      ),
    );
    await t.pumpAndSettle(const Duration(milliseconds: 200));

    expect(find.byKey(const Key('identifierField')), findsOneWidget);
    await t.enterText(
      find.byKey(const Key('identifierField')),
      'ramesh@atol.example',
    );
    await t.enterText(find.byKey(const Key('passwordField')), 'Secret#123');
    await t.tap(find.widgetWithText(FilledButton, 'Sign in'));
    await t.pump(const Duration(seconds: 1));
    await t.pump(const Duration(seconds: 1));

    final login = api.adapter.requests.firstWhere(
      (r) => r.path == '/auth/login',
    );
    expect((login.data as Map)['identifier'], 'ramesh@atol.example');
    expect(tokens.access, 'access-1');
    // The login screen is gone: the person is on the team home.
    expect(find.byKey(const Key('identifierField')), findsNothing);
  });

  testWidgets('offline quote is saved as "Not sent", then sent when online', (
    t,
  ) async {
    final api = _Api()..online = false;
    final tokens = MemoryTokenStore()
      ..access = 'a'
      ..refresh = 'r';
    final db = AppDatabase.memory();
    addTearDown(db.close);
    final overrides = <Override>[
      tokenStoreProvider.overrideWithValue(tokens),
      databaseProvider.overrideWithValue(db),
      dioProvider.overrideWithValue(api.dio('partner', tokens)),
      offlineProvider.overrideWith((ref) => Stream.value(!api.online)),
      vendorRequirementDetailProvider.overrideWith(
        (ref, key) async => Cached(_placement()),
      ),
      quoteContextProvider.overrideWith((ref, key) async => Cached(_context())),
    ];
    final container = await pumpApp(
      t,
      Builder(
        builder: (context) => Scaffold(
          body: Center(
            child: FilledButton(
              onPressed: () => Navigator.of(context).push(
                MaterialPageRoute<void>(
                  builder: (_) =>
                      const QuoteScreen(kind: 'placement', id: 'p1'),
                ),
              ),
              child: const Text('Open quote'),
            ),
          ),
        ),
      ),
      overrides: overrides,
    );
    await t.tap(find.text('Open quote'));
    await t.pumpAndSettle();

    // Fill the rate and send while offline.
    await t.enterText(find.byType(TextFormField).first, '85000');
    await t.pump();
    final send = find.text('Submit quotation');
    await t.scrollUntilVisible(
      send,
      300,
      scrollable: find
          .descendant(
            of: find.byType(QuoteScreen),
            matching: find.byType(Scrollable),
          )
          .first,
    );
    await t.tap(send);
    await t.pumpAndSettle();
    await t.tap(find.text('Yes, send'));
    await t.pumpAndSettle();

    // Saved on the phone, nothing reached the server.
    expect(
      find.text('Saved. It will be sent when you are online.'),
      findsOneWidget,
    );
    final outbox = container.read(outboxRepositoryProvider);
    expect(await outbox.unsentCount(), 1);
    final queued = (await outbox.pending()).single;
    expect(queued.path, '/vendor/quotes');
    expect((jsonDecode(queued.body!) as Map)['ratePaise'], 8500000);

    // Open the quote again: it shows the "Not sent" state.
    await t.tap(find.text('Open quote'));
    await t.pumpAndSettle();
    expect(find.textContaining('Not sent'), findsWidgets);

    // The network returns: the outbox flushes with the idempotency key.
    api.online = true;
    await outbox.flush(container.read(dioProvider));
    await t.pumpAndSettle();
    expect(await outbox.unsentCount(), 0);
    final sent = api.adapter.requests.where(
      (r) => r.path == '/vendor/quotes' && r.method == 'POST',
    );
    expect(sent.last.headers['Idempotency-Key'], queued.idempotencyKey);
    expect(find.textContaining('Not sent'), findsNothing);
  });
}
