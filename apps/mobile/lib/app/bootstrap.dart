import 'package:atol_mobile/app/app.dart';
import 'package:atol_mobile/app/error_reporting.dart';
import 'package:atol_mobile/core/config/env.dart';
import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/l10n/locale_controller.dart';
import 'package:atol_mobile/features/notifications/application/push_providers.dart';
import 'package:atol_mobile/features/notifications/data/firebase_push_service.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Shared start-up for every `main_<flavor>.dart`.
Future<void> bootstrap(Flavor flavor) async {
  WidgetsFlutterBinding.ensureInitialized();
  Env.assertSecure();
  final info = await PackageInfo.fromPlatform();
  // Sentry first, then our handlers, which replace Sentry's so each error is
  // reported once, through reportError.
  await initCrashReporting(
    dsn: Env.sentryDsn,
    flavorKey: flavor.key,
    appEnv: Env.env,
    release: 'atol-${flavor.key}@${info.version}+${info.buildNumber}',
  );
  installErrorHandlers();
  await initializeDateFormatting('en_IN');
  await initializeDateFormatting('hi');
  final prefs = await SharedPreferences.getInstance();
  // Push starts only when the Firebase config files are in the build; without
  // them this is the no-op service and the app runs as before.
  final lang =
      prefs.getString(LocaleController.prefsKey) ?? flavor.defaultLanguage;
  final t = lookupAppLocalizations(Locale(lang == 'hi' ? 'hi' : 'en'));
  final push = await createPushService(
    requirementsChannelName: t.push_channel_requirements,
    criticalChannelName: t.push_channel_critical,
  );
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
        pushServiceProvider.overrideWithValue(push),
      ],
      child: const AtolApp(),
    ),
  );
}
