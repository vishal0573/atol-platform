import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/widgets/bell_button.dart';
import 'package:atol_mobile/features/auth/application/session_controller.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Profile and log-out buttons shared by the home screens.
List<Widget> homeAppBarActions(BuildContext context, WidgetRef ref) {
  final l = AppLocalizations.of(context);
  return [
    const BellButton(),
    IconButton(
      tooltip: l.nav_profile,
      icon: const Icon(Icons.account_circle_outlined),
      onPressed: () => context.push(Routes.profile),
    ),
    IconButton(
      tooltip: l.common_logout,
      icon: const Icon(Icons.logout),
      onPressed: () => ref.read(sessionControllerProvider.notifier).logout(),
    ),
  ];
}
