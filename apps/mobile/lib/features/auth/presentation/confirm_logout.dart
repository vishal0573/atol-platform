import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/features/auth/application/session_controller.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Signs the person out. When writes are still waiting to be sent, asks first,
/// because signing out removes them from the phone.
Future<void> confirmAndLogout(BuildContext context, WidgetRef ref) async {
  final l = AppLocalizations.of(context);
  var unsent = 0;
  try {
    unsent = await ref.read(outboxRepositoryProvider).unsentCount();
  } on Object {
    // Cannot count: sign out without the warning rather than block it.
  }
  if (unsent > 0) {
    if (!context.mounted) return;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l.logout_unsent_title),
        content: Text(l.logout_unsent_body(unsent)),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(l.common_cancel),
          ),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(l.common_logout),
          ),
        ],
      ),
    );
    if (ok != true) return;
  }
  await ref.read(sessionControllerProvider.notifier).logout();
}
