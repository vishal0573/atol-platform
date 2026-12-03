import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/features/notifications/application/push_providers.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Wraps a home screen: once, when push is available and not yet asked,
/// opens the explained permission screen. With the no-op service it never
/// shows anything.
class PushPromptTrigger extends ConsumerStatefulWidget {
  const PushPromptTrigger({required this.child, super.key});

  final Widget child;

  @override
  ConsumerState<PushPromptTrigger> createState() => _PushPromptTriggerState();
}

class _PushPromptTriggerState extends ConsumerState<PushPromptTrigger> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      try {
        final needed = await ref.read(pushPromptNeededProvider.future);
        if (needed && mounted) {
          await context.push(Routes.notificationPermission);
        }
      } on Object {
        // No prompt is better than a crash on the home screen.
      }
    });
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
