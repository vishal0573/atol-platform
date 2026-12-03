import 'dart:async';

import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/launch/contact_launcher.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/skeleton_list.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/features/help/data/help_providers.dart';
import 'package:atol_mobile/features/help/domain/help_models.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Guided tour (P-HLP-01): one idea per step with a big Next button, always
/// skippable. Opens by itself on first login (see `PushPromptTrigger`) and
/// again from Help ([force]). Back counts as skip. The last step offers the
/// helpdesk call and the help videos.
class TourScreen extends ConsumerWidget {
  const TourScreen({this.force = false, super.key});

  final bool force;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final tour = ref.watch(helpTourProvider(force));
    return tour.when(
      loading: () => Scaffold(
        appBar: AtolAppBar(title: l.tour_title),
        body: const SingleChildScrollView(child: SkeletonList()),
      ),
      error: (e, _) => Scaffold(
        appBar: AtolAppBar(title: l.tour_title),
        body: ErrorView(
          failure: failureFrom(e),
          onRetry: () => ref.invalidate(helpTourProvider(force)),
        ),
      ),
      data: (cached) {
        final t = cached.value;
        if (t == null || t.steps.isEmpty) {
          return Scaffold(
            appBar: AtolAppBar(title: l.tour_title),
            body: EmptyView(
              title: l.help_tour_unavailable,
              icon: Icons.tour_outlined,
            ),
          );
        }
        return TourPager(tour: t);
      },
    );
  }
}

class TourPager extends ConsumerStatefulWidget {
  const TourPager({required this.tour, super.key});

  final HelpTour tour;

  @override
  ConsumerState<TourPager> createState() => _TourPagerState();
}

class _TourPagerState extends ConsumerState<TourPager> {
  int _index = 0;
  bool _closing = false;

  Future<void> _close({required bool skipped}) async {
    if (_closing) return;
    setState(() => _closing = true);
    final navigator = Navigator.of(context);
    await ref
        .read(helpRepositoryProvider)
        .finishTour(widget.tour, skipped: skipped);
    if (!mounted) return;
    if (navigator.canPop()) navigator.pop();
  }

  Future<void> _call(BuildContext context) async {
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final uri = telUri(widget.tour.helpdeskPhone);
    if (uri == null) {
      messenger.showSnackBar(SnackBar(content: Text(l.help_no_helpdesk)));
      return;
    }
    if (!await ref.read(externalLauncherProvider).open(uri)) {
      messenger.showSnackBar(SnackBar(content: Text(l.help_call_failed)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final steps = widget.tour.steps;
    final last = _index == steps.length - 1;
    final step = steps[_index];
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) unawaited(_close(skipped: true));
      },
      child: Scaffold(
        appBar: AtolAppBar(title: l.tour_title),
        body: SafeArea(
          child: Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      l.tour_step_of(_index + 1, steps.length),
                      style: t.titleMedium,
                    ),
                    const SizedBox(height: 8),
                    ClipRRect(
                      borderRadius: BorderRadius.circular(6),
                      child: LinearProgressIndicator(
                        value: (_index + 1) / steps.length,
                        minHeight: 10,
                        backgroundColor: AtolColors.blue100,
                        color: AtolColors.blue,
                      ),
                    ),
                  ],
                ),
              ),
              Expanded(
                child: SingleChildScrollView(
                  padding: const EdgeInsets.all(24),
                  child: Column(
                    children: [
                      const SizedBox(height: 16),
                      const ExcludeSemantics(
                        child: Icon(
                          Icons.lightbulb_outline,
                          size: 72,
                          color: AtolColors.blue,
                        ),
                      ),
                      const SizedBox(height: 24),
                      Semantics(
                        container: true,
                        liveRegion: true,
                        child: Text(
                          step.text,
                          style: t.headlineSmall?.copyWith(height: 1.4),
                          textAlign: TextAlign.center,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (last) ...[
                      BigButton(
                        label: l.help_call_helpdesk,
                        icon: Icons.call,
                        outlined: true,
                        onPressed: () => _call(context),
                      ),
                      const SizedBox(height: 8),
                      BigButton(
                        label: l.help_videos_title,
                        icon: Icons.ondemand_video_outlined,
                        outlined: true,
                        onPressed: () => context.push(Routes.help),
                      ),
                      const SizedBox(height: 8),
                    ],
                    BigButton(
                      label: last ? l.tour_done : l.tour_next,
                      icon: last ? Icons.check : Icons.arrow_forward,
                      loading: _closing,
                      onPressed: () => last
                          ? _close(skipped: false)
                          : setState(() => _index++),
                    ),
                    if (!last)
                      TextButton(
                        style: TextButton.styleFrom(
                          minimumSize: const Size.fromHeight(56),
                        ),
                        onPressed: _closing
                            ? null
                            : () => _close(skipped: true),
                        child: Text(l.tour_skip),
                      ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
