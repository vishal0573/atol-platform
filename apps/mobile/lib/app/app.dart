import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/l10n/locale_controller.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/theme/atol_theme.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Root widget shared by the three flavors. Rebuilds the theme and strings
/// as soon as the language changes.
class AtolApp extends ConsumerWidget {
  const AtolApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final config = ref.watch(flavorConfigProvider);
    final locale = ref.watch(localeProvider);
    final router = ref.watch(routerProvider);
    final upgrade = ref.watch(upgradeRequiredProvider);
    return MaterialApp.router(
      title: config.appName,
      debugShowCheckedModeBanner: false,
      locale: locale,
      supportedLocales: LocaleController.supported,
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      theme: atolTheme(locale: locale, flavor: config.flavor),
      routerConfig: router,
      builder: (context, child) {
        // Clamp system text scale to 0.9 - 2.0 (design target 1.3).
        final mq = MediaQuery.of(context);
        return MediaQuery(
          data: mq.copyWith(
            textScaler: mq.textScaler.clamp(
              minScaleFactor: 0.9,
              maxScaleFactor: 2,
            ),
          ),
          child: upgrade ? const _UpgradeRequired() : child!,
        );
      },
    );
  }
}

class _UpgradeRequired extends StatelessWidget {
  const _UpgradeRequired();

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Scaffold(
      body: SafeArea(
        child: EmptyView(
          icon: Icons.system_update,
          title: l.state_upgrade_title,
          body: l.state_upgrade_body,
        ),
      ),
    );
  }
}
