import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/features/profile/application/language_sync.dart';
import 'package:atol_mobile/features/profile/application/me_providers.dart';
import 'package:atol_mobile/features/profile/presentation/devices_screen.dart';
import 'package:atol_mobile/features/profile/presentation/profile_screen.dart';
import 'package:atol_mobile/features/update/presentation/upgrade_required_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'helpers/profile_api.dart';
import 'helpers/pump_app.dart';

Future<void> _settle(WidgetTester t) async {
  for (var i = 0; i < 5; i++) {
    await t.pump(const Duration(milliseconds: 100));
  }
}

class _RecordingSync implements LanguageSync {
  final pushed = <String>[];

  @override
  Future<void> push(String languageCode) async => pushed.add(languageCode);

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  group('ProfileScreen', () {
    testWidgets('shows /me details, manager and delegate (team)', (t) async {
      final api = ProfileApi();
      t.view
        ..physicalSize = const Size(800, 2400)
        ..devicePixelRatio = 1;
      addTearDown(t.view.reset);
      await pumpApp(
        t,
        const ProfileScreen(),
        flavor: Flavor.team,
        overrides: profileOverrides(api),
      );
      await _settle(t);
      expect(find.text('Ramesh Kumar'), findsOneWidget);
      expect(find.text('ATOL-0042'), findsOneWidget);
      expect(find.text('Sunita Rao'), findsOneWidget);
      expect(find.text('Mumbai Branch'), findsOneWidget);
      expect(find.text('Anil Mehta'), findsOneWidget);
      expect(
        find.textContaining('covers for you until 10-Dec-2026'),
        findsOneWidget,
      );
      expect(find.text('My devices'), findsOneWidget);
    });

    testWidgets('language switch persists the choice', (t) async {
      final api = ProfileApi();
      final sync = _RecordingSync();
      t.view
        ..physicalSize = const Size(800, 2400)
        ..devicePixelRatio = 1;
      addTearDown(t.view.reset);
      await pumpApp(
        t,
        const ProfileScreen(),
        flavor: Flavor.team,
        overrides: [
          ...profileOverrides(api),
          languageSyncProvider.overrideWithValue(sync),
        ],
      );
      await _settle(t);
      await t.tap(find.text('हिन्दी'));
      await _settle(t);
      expect(find.text('मेरी प्रोफ़ाइल'), findsOneWidget);
      final prefs = await SharedPreferences.getInstance();
      expect(prefs.getString('language'), 'hi');
      expect(sync.pushed, [
        'hi',
      ]); // also sent to PATCH /me (through the outbox)
    });

    testWidgets('partner sees a simple profile without staff rows', (t) async {
      final api = ProfileApi(type: 'VENDOR');
      await pumpApp(
        t,
        const ProfileScreen(),
        overrides: profileOverrides(api),
      );
      await _settle(t);
      expect(find.text('Kumar Roadlines'), findsOneWidget);
      expect(find.text('Reporting manager'), findsNothing);
      expect(find.text('My devices'), findsNothing);
    });

    testWidgets('offline falls back to the saved copy', (t) async {
      final api = ProfileApi();
      final container = await pumpApp(
        t,
        const ProfileScreen(),
        flavor: Flavor.team,
        overrides: profileOverrides(api),
      );
      await _settle(t);
      expect(find.text('Ramesh Kumar'), findsOneWidget);
      api.meStatus = 0; // network gone
      container.invalidate(meProvider);
      await _settle(t);
      expect(find.text('Ramesh Kumar'), findsOneWidget);
      expect(container.read(meProvider).value?.fromCache, isTrue);
    });

    testWidgets('error shows retry', (t) async {
      final api = ProfileApi(meStatus: 0);
      await pumpApp(
        t,
        const ProfileScreen(),
        flavor: Flavor.team,
        overrides: profileOverrides(api),
      );
      await _settle(t);
      expect(find.text('Try again'), findsOneWidget);
    });
  });

  group('DevicesScreen', () {
    testWidgets('marks this phone and logs out another after confirm', (
      t,
    ) async {
      final api = ProfileApi();
      await pumpApp(
        t,
        const DevicesScreen(),
        flavor: Flavor.team,
        overrides: profileOverrides(api),
      );
      await _settle(t);
      expect(find.text('This phone'), findsOneWidget);
      expect(find.text('Samsung SM-A515F'), findsOneWidget);
      // Only the other phone has a logout button.
      expect(find.text('Log out this phone'), findsOneWidget);

      await t.tap(find.text('Log out this phone'));
      await _settle(t);
      expect(find.text('Log out Redmi 9A?'), findsOneWidget);
      await t.tap(find.widgetWithText(TextButton, 'Log out this phone'));
      await _settle(t);

      expect(api.deleted, ['d2']);
      expect(find.text('Redmi 9A'), findsNothing);
      expect(find.text('Phone logged out'), findsOneWidget);
    });

    testWidgets('cancel does not call the API', (t) async {
      final api = ProfileApi();
      await pumpApp(
        t,
        const DevicesScreen(),
        flavor: Flavor.team,
        overrides: profileOverrides(api),
      );
      await _settle(t);
      await t.tap(find.text('Log out this phone'));
      await _settle(t);
      await t.tap(find.text('Cancel'));
      await _settle(t);
      expect(api.deleted, isEmpty);
    });
  });

  group('UpgradeRequiredScreen', () {
    testWidgets('426 shows versions; check again clears when updated', (
      t,
    ) async {
      final api = ProfileApi();
      final container = await pumpApp(
        t,
        const UpgradeRequiredScreen(info: UpgradeInfo(minVersion: '9.0.0')),
        flavor: Flavor.team,
        overrides: profileOverrides(api, version: '9.1.0'),
      );
      container.read(upgradeRequiredProvider.notifier).mark('9.0.0');
      await t.pump();
      expect(find.text('Needed version: 9.0.0'), findsOneWidget);
      expect(find.text('Your version: 9.1.0'), findsOneWidget);
      await t.tap(find.text('I have updated - check again'));
      await _settle(t);
      expect(container.read(upgradeRequiredProvider), isNull);
    });

    testWidgets('check again keeps blocking while still too old', (t) async {
      final api = ProfileApi(min: '9.0.0');
      final container = await pumpApp(
        t,
        const UpgradeRequiredScreen(info: UpgradeInfo(minVersion: '9.0.0')),
        flavor: Flavor.team,
        overrides: profileOverrides(api),
      );
      container.read(upgradeRequiredProvider.notifier).mark('9.0.0');
      await t.tap(find.text('I have updated - check again'));
      await _settle(t);
      expect(container.read(upgradeRequiredProvider), isNotNull);
      expect(find.textContaining('Still the old version'), findsOneWidget);
    });
  });

  test('meProvider records min version and blocks an old build', () async {
    SharedPreferences.setMockInitialValues({});
    final prefs = await SharedPreferences.getInstance();
    final api = ProfileApi(min: '2.0.0');
    final container = ProviderContainer(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(prefs),
        flavorConfigProvider.overrideWithValue(
          const FlavorConfig(
            flavor: Flavor.team,
            apiBaseUrl: 'http://x',
            env: 'test',
          ),
        ),
        ...profileOverrides(api),
      ],
    );
    addTearDown(container.dispose);
    await container.read(meProvider.future);
    expect(prefs.getString('cfg_min_app_version'), '2.0.0');
    expect(container.read(upgradeRequiredProvider)?.minVersion, '2.0.0');
  });
}
