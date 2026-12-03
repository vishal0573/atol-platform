import 'package:flutter/material.dart';

/// Large primary action (>= 56dp). Disabled while [loading] so a second tap
/// cannot double-submit.
class BigButton extends StatelessWidget {
  const BigButton({
    required this.label,
    required this.onPressed,
    this.icon,
    this.loading = false,
    this.outlined = false,
    super.key,
  });

  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;
  final bool loading;
  final bool outlined;

  static const minHeight = 56.0;

  @override
  Widget build(BuildContext context) {
    final enabled = onPressed != null && !loading;
    final child = loading
        ? const SizedBox.square(
            dimension: 24,
            child: CircularProgressIndicator(strokeWidth: 3),
          )
        : Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (icon != null) ...[
                Icon(icon, size: 24),
                const SizedBox(width: 8),
              ],
              Flexible(child: Text(label, textAlign: TextAlign.center)),
            ],
          );
    const style = ButtonStyle(
      minimumSize: WidgetStatePropertyAll(Size.fromHeight(minHeight)),
    );
    return Semantics(
      button: true,
      enabled: enabled,
      label: label,
      excludeSemantics: true,
      onTap: enabled ? onPressed : null,
      child: outlined
          ? OutlinedButton(
              style: style,
              onPressed: enabled ? onPressed : null,
              child: child,
            )
          : FilledButton(
              style: style,
              onPressed: enabled ? onPressed : null,
              child: child,
            ),
    );
  }
}
