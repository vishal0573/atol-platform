import 'package:atol_mobile/core/theme/atol_theme.dart';
import 'package:flutter/material.dart';

/// App bar with a 4dp per-flavor accent ribbon underneath.
class AtolAppBar extends StatelessWidget implements PreferredSizeWidget {
  const AtolAppBar({required this.title, this.actions, super.key});

  final String title;
  final List<Widget>? actions;

  @override
  Size get preferredSize => const Size.fromHeight(56 + 4);

  @override
  Widget build(BuildContext context) {
    final accent =
        Theme.of(context).extension<FlavorAccent>()?.color ??
        Colors.transparent;
    return AppBar(
      title: FittedBox(fit: BoxFit.scaleDown, child: Text(title)),
      actions: actions,
      bottom: PreferredSize(
        preferredSize: const Size.fromHeight(4),
        child: ColoredBox(
          color: accent,
          child: const SizedBox(height: 4, width: double.infinity),
        ),
      ),
    );
  }
}
