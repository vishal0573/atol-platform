import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/features/notifications/application/push_providers.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Explains why notifications are useful BEFORE the system dialog appears
/// (ATOL-324). Shown once. "Not now" never blocks the app.
class NotificationPermissionScreen extends ConsumerStatefulWidget {
  const NotificationPermissionScreen({super.key});

  @override
  ConsumerState<NotificationPermissionScreen> createState() =>
      _NotificationPermissionScreenState();
}

class _NotificationPermissionScreenState
    extends ConsumerState<NotificationPermissionScreen> {
  bool _busy = false;

  Future<void> _close({required bool allow}) async {
    if (_busy) return;
    setState(() => _busy = true);
    final nav = Navigator.of(context);
    try {
      if (allow) await ref.read(pushServiceProvider).requestPermission();
      await markPushPromptSeen(ref);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
    if (mounted && nav.canPop()) nav.pop();
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final points = [
      (Icons.local_shipping_outlined, l.push_point_new),
      (Icons.timer_outlined, l.push_point_deadline),
      (Icons.volume_off_outlined, l.push_point_quiet),
    ];
    return Scaffold(
      appBar: AtolAppBar(title: l.push_title),
      body: SafeArea(
        child: Column(
          children: [
            Expanded(
              child: ListView(
                padding: const EdgeInsets.all(24),
                children: [
                  const Center(
                    child: ExcludeSemantics(
                      child: Icon(
                        Icons.notifications_active_outlined,
                        size: 80,
                        color: AtolColors.blue,
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),
                  Text(
                    l.push_headline,
                    style: t.headlineSmall,
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 8),
                  Text(
                    l.push_body,
                    style: t.bodyLarge,
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 24),
                  for (final p in points)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 8),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Icon(p.$1, color: AtolColors.blue, size: 28),
                          const SizedBox(width: 16),
                          Expanded(child: Text(p.$2, style: t.bodyLarge)),
                        ],
                      ),
                    ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(24, 0, 24, 16),
              child: Column(
                children: [
                  BigButton(
                    label: l.push_allow,
                    icon: Icons.notifications_active,
                    loading: _busy,
                    onPressed: () => _close(allow: true),
                  ),
                  const SizedBox(height: 12),
                  BigButton(
                    label: l.push_not_now,
                    outlined: true,
                    onPressed: _busy ? null : () => _close(allow: false),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
