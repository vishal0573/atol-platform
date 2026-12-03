import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/launch/contact_launcher.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/cached_async_view.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/features/help/data/help_providers.dart';
import 'package:atol_mobile/features/help/domain/help_models.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Help (P-HLP-02/03, T-HLP-01, M-HLP-01): call the helpdesk, replay the
/// tour, watch short videos. The same screen in all three apps.
class HelpScreen extends ConsumerWidget {
  const HelpScreen({super.key});

  Future<void> _call(BuildContext context, WidgetRef ref, String? phone) async {
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final uri = telUri(phone);
    if (uri == null) {
      messenger.showSnackBar(SnackBar(content: Text(l.help_no_helpdesk)));
      return;
    }
    final ok = await ref.read(externalLauncherProvider).open(uri);
    if (!ok) {
      messenger.showSnackBar(SnackBar(content: Text(l.help_call_failed)));
    }
  }

  Future<void> _watch(
    BuildContext context,
    WidgetRef ref,
    HelpVideo v,
  ) async {
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    final url = v.url == null ? null : Uri.tryParse(v.url!);
    if (url == null) {
      messenger.showSnackBar(SnackBar(content: Text(l.help_video_unavailable)));
      return;
    }
    if (ref.read(offlineProvider).value ?? false) {
      messenger.showSnackBar(
        SnackBar(content: Text(l.help_video_needs_internet)),
      );
      return;
    }
    final ok = await ref.read(externalLauncherProvider).open(url);
    if (!ok) {
      messenger.showSnackBar(
        SnackBar(content: Text(l.help_video_needs_internet)),
      );
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final phone = ref.watch(helpdeskProvider).value?.value;
    final tour = ref.watch(helpTourProvider(true));
    // Hide "show the tour" only when we know there is no tour.
    final hasTour =
        tour.isLoading || tour.hasError || tour.value?.value != null;
    return Scaffold(
      appBar: AtolAppBar(title: l.help_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                BigButton(
                  label: l.help_call_helpdesk,
                  icon: Icons.call,
                  onPressed: () => _call(context, ref, phone),
                ),
                if (hasTour) ...[
                  const SizedBox(height: 12),
                  BigButton(
                    label: l.help_show_tour,
                    icon: Icons.tour_outlined,
                    outlined: true,
                    onPressed: () => context.push(Routes.tourAgain),
                  ),
                ],
                const SizedBox(height: 16),
                Text(
                  l.help_videos_title,
                  style: Theme.of(context).textTheme.titleLarge,
                ),
              ],
            ),
          ),
          Expanded(
            child: CachedAsyncView<List<HelpVideo>>(
              value: ref.watch(helpVideosProvider),
              onRefresh: () async {
                ref.invalidate(helpVideosProvider);
                try {
                  await ref.read(helpVideosProvider.future);
                } on Object {
                  // The list shows its own error state.
                }
              },
              builder: (context, videos) {
                if (videos.isEmpty) {
                  return SizedBox(
                    height: 320,
                    child: EmptyView(
                      title: l.help_videos_empty_title,
                      body: l.help_videos_empty_body,
                      icon: Icons.ondemand_video_outlined,
                    ),
                  );
                }
                return Column(
                  children: [
                    for (final v in videos)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: _VideoCard(
                          video: v,
                          onTap: () => _watch(context, ref, v),
                        ),
                      ),
                  ],
                );
              },
            ),
          ),
        ],
      ),
    );
  }
}

class _VideoCard extends StatelessWidget {
  const _VideoCard({required this.video, required this.onTap});

  final HelpVideo video;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Card(
      margin: EdgeInsets.zero,
      clipBehavior: Clip.antiAlias,
      child: Semantics(
        button: true,
        label: '${l.help_video_watch}: ${video.title}',
        excludeSemantics: true,
        child: InkWell(
          onTap: onTap,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 72),
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Row(
                children: [
                  const Icon(
                    Icons.play_circle_outline,
                    size: 40,
                    color: AtolColors.blue,
                  ),
                  const SizedBox(width: 16),
                  Expanded(
                    child: Text(
                      video.title,
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
