import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/features/help/data/help_providers.dart';
import 'package:atol_mobile/features/notifications/application/push_providers.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Wraps a home screen with the first-run prompts, one after the other: once,
/// when push is available and not yet asked, the explained permission screen;
/// then the guided tour when this person has not seen it (ATOL-619). With the
/// no-op push service and no tour it never shows anything.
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
      try {
        final tour = (await ref.read(helpTourProvider(false).future)).value;
        if (tour != null &&
            tour.show &&
            tour.steps.isNotEmpty &&
            !ref.read(helpRepositoryProvider).doneHere(tour) &&
            mounted) {
          await context.push(Routes.tour);
        }
      } on Object {
        // No tour is better than a crash on the home screen.
      }
    });
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
