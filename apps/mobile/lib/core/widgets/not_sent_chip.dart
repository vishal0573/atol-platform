import 'package:atol_mobile/core/theme/status_style.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';

/// Red "Not sent - will send when online" chip for queued writes.
/// [failed] shows the "could not send" variant instead.
class NotSentChip extends StatelessWidget {
  const NotSentChip({this.failed = false, this.onTap, super.key});

  final bool failed;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final text = failed ? l.outbox_failed : l.outbox_not_sent;
    const c = StatusColor.red;
    return Semantics(
      label: text,
      button: onTap != null,
      excludeSemantics: true,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(999),
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 48),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: c.tint,
              borderRadius: BorderRadius.circular(999),
              border: Border.all(color: c.solid, width: 1.5),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  failed ? Icons.error : Icons.cloud_off,
                  size: 20,
                  color: c.solid,
                ),
                const SizedBox(width: 6),
                Flexible(
                  child: Text(
                    text,
                    style: Theme.of(
                      context,
                    ).textTheme.labelMedium?.copyWith(color: c.text),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
