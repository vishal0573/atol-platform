import 'dart:io';

import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/l10n/locale_controller.dart';
import 'package:atol_mobile/core/theme/atol_theme.dart';
import 'package:atol_mobile/features/notifications/data/notifications_providers.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Wraps [child] in providers, localisations and theme like the real app
/// (without the router) and rebuilds when the language changes.
Future<ProviderContainer> pumpApp(
  WidgetTester tester,
  Widget child, {
  Flavor flavor = Flavor.partner,
  String language = 'en',
  List<Override> overrides = const [],
  double textScale = 1,
}) async {
  SharedPreferences.setMockInitialValues({'language': language});
  final prefs = await SharedPreferences.getInstance();
  final container = ProviderContainer(
    // Riverpod 3 retries failed providers; screens show their own retry button.
    retry: (_, _) => null,
    overrides: [
      sharedPreferencesProvider.overrideWithValue(prefs),
      flavorConfigProvider.overrideWithValue(
        FlavorConfig(
          flavor: flavor,
          apiBaseUrl: 'http://localhost',
          env: 'test',
        ),
      ),
      // The bell on the home screens asks the API; tests have none.
      unreadCountProvider.overrideWith((ref) async => 0),
      ...overrides,
    ],
  );
  addTearDown(container.dispose);
  await tester.pumpWidget(
    UncontrolledProviderScope(
      container: container,
      child: Consumer(
        builder: (context, ref, _) {
          final locale = ref.watch(localeProvider);
          return MaterialApp(
            locale: locale,
            supportedLocales: LocaleController.supported,
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            theme: atolTheme(locale: locale, flavor: flavor),
            builder: (context, c) => MediaQuery(
              data: MediaQuery.of(
                context,
              ).copyWith(textScaler: TextScaler.linear(textScale)),
              child: c!,
            ),
            home: child,
          );
        },
      ),
    ),
  );
  await tester.pump();
  return container;
}

/// Registers the bundled Noto fonts (and the Material icon font) so golden
/// screenshots and text metrics match the device instead of the test font.
Future<void> loadAppFonts() async {
  Future<void> load(String family, List<String> assets) async {
    final loader = FontLoader(family);
    for (final a in assets) {
      loader.addFont(rootBundle.load(a));
    }
    await loader.load();
  }

  await load('NotoSans', [
    'assets/fonts/NotoSans-Regular.ttf',
    'assets/fonts/NotoSans-Medium.ttf',
    'assets/fonts/NotoSans-Bold.ttf',
  ]);
  await load('NotoSansDevanagari', [
    'assets/fonts/NotoSansDevanagari-Regular.ttf',
    'assets/fonts/NotoSansDevanagari-Medium.ttf',
    'assets/fonts/NotoSansDevanagari-Bold.ttf',
  ]);
  final icons = File(
    '${Platform.environment['FLUTTER_ROOT'] ?? 'C:/Tools/flutter'}'
    '/bin/cache/artifacts/material_fonts/MaterialIcons-Regular.otf',
  );
  if (icons.existsSync()) {
    final bytes = icons.readAsBytesSync();
    await (FontLoader(
      'MaterialIcons',
    )..addFont(Future.syncValue(ByteData.sublistView(bytes)))).load();
  }
}
