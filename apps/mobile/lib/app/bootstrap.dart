import 'package:atol_mobile/app/app.dart';
import 'package:atol_mobile/core/config/env.dart';
import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Shared start-up for every `main_<flavor>.dart`.
Future<void> bootstrap(Flavor flavor) async {
  WidgetsFlutterBinding.ensureInitialized();
  await initializeDateFormatting('en_IN');
  await initializeDateFormatting('hi');
  final prefs = await SharedPreferences.getInstance();
  final info = await PackageInfo.fromPlatform();
  runApp(
    ProviderScope(
      // Failed loads show an error state with a retry button, not silent retries.
      retry: (_, _) => null,
      overrides: [
        flavorConfigProvider.overrideWithValue(
          FlavorConfig(
            flavor: flavor,
            apiBaseUrl: Env.apiBaseUrl,
            env: Env.env,
          ),
        ),
        sharedPreferencesProvider.overrideWithValue(prefs),
        appVersionProvider.overrideWithValue(info.version),
      ],
      child: const AtolApp(),
    ),
  );
}
