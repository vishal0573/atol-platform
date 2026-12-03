import 'package:atol_mobile/core/theme/colors.dart';
import 'package:flutter/material.dart';

/// Big icon-over-label button for home screens (>= 88dp high). [badge] is a
/// short text such as "3 new" shown as a pill, so a count never relies on
/// colour alone.
class ShortcutTile extends StatelessWidget {
  const ShortcutTile({
    required this.icon,
    required this.label,
    required this.onTap,
    this.badge,
    super.key,
  });

  final IconData icon;
  final String label;
  final String? badge;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Card(
      margin: EdgeInsets.zero,
      clipBehavior: Clip.antiAlias,
      child: Semantics(
        button: true,
        label: badge == null ? label : '$label, $badge',
        excludeSemantics: true,
        child: InkWell(
          onTap: onTap,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 96),
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(icon, size: 32, color: AtolColors.blue),
                  const SizedBox(height: 8),
                  Text(
                    label,
                    style: t.titleSmall,
                    textAlign: TextAlign.center,
                  ),
                  if (badge != null) ...[
                    const SizedBox(height: 6),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 2,
                      ),
                      decoration: BoxDecoration(
                        color: AtolColors.blue50,
                        borderRadius: BorderRadius.circular(999),
                        border: Border.all(color: AtolColors.blueDark),
                      ),
                      child: Text(
                        badge!,
                        style: t.labelMedium?.copyWith(
                          color: AtolColors.blueDark,
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Two tiles per row (one per row when the screen is very narrow).
class ShortcutGrid extends StatelessWidget {
  const ShortcutGrid({required this.children, super.key});

  final List<Widget> children;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, c) {
      const gap = 12.0;
      final w = c.maxWidth >= 300 ? (c.maxWidth - gap) / 2 : c.maxWidth;
      return Wrap(
        spacing: gap,
        runSpacing: gap,
        children: [for (final x in children) SizedBox(width: w, child: x)],
      );
    },
  );
}
