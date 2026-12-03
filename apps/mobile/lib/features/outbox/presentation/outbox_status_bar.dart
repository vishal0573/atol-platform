import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/theme/status_style.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// "3 items waiting to send" bar on the home screens; red when something
/// could not be sent. One tap opens the list of unsent items. Hidden when
/// nothing is waiting.
class OutboxStatusBar extends ConsumerWidget {
  const OutboxStatusBar({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final unsent = ref.watch(unsentEntriesProvider).value ?? const [];
    if (unsent.isEmpty) return const SizedBox.shrink();
    return OutboxStatusBarView(
      count: unsent.length,
      failed: unsent.any((e) => e.status == OutboxStatus.failed),
      onTap: () => context.push(Routes.outbox),
    );
  }
}

class OutboxStatusBarView extends StatelessWidget {
  const OutboxStatusBarView({
    required this.count,
    required this.failed,
    required this.onTap,
    super.key,
  });

  final int count;
  final bool failed;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final c = failed ? StatusColor.red : StatusColor.amber;
    final text = l.outbox_pending_count(count);
    return Padding(
      padding: const EdgeInsets.only(top: 12),
      child: Semantics(
        button: true,
        liveRegion: true,
        label: text,
        excludeSemantics: true,
        child: Material(
          color: c.tint,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
            side: BorderSide(color: c.solid, width: 1.5),
          ),
          child: InkWell(
            borderRadius: BorderRadius.circular(12),
            onTap: onTap,
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 56),
              child: Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: 12,
                  vertical: 8,
                ),
                child: Row(
                  children: [
                    Icon(
                      failed ? Icons.error : Icons.cloud_off,
                      color: c.solid,
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Text(
                        text,
                        style: Theme.of(context).textTheme.titleSmall?.copyWith(
                          color: c.text,
                        ),
                      ),
                    ),
                    Icon(Icons.chevron_right, color: c.text),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
