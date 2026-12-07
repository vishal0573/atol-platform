import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/home_actions.dart';
import 'package:atol_mobile/core/widgets/language_switch.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/features/announcements/data/announcements_providers.dart';
import 'package:atol_mobile/features/auth/application/session_controller.dart';
import 'package:atol_mobile/features/notifications/presentation/push_prompt_trigger.dart';
import 'package:atol_mobile/features/outbox/presentation/outbox_status_bar.dart';
import 'package:atol_mobile/features/profile/application/me_providers.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Team home: big tiles, one job each. A tile shows only when the signed-in
/// user holds the permission the server checks for it (`/me` permissions);
/// the server still refuses everything else. Own fleet is two taps from here.
class TeamHomeScreen extends ConsumerWidget {
  const TeamHomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final config = ref.watch(flavorConfigProvider);
    final name = (ref.watch(sessionControllerProvider).userName ?? '').trim();
    final t = Theme.of(context).textTheme;
    final unread = ref.watch(unreadAnnouncementsProvider);
    final me = ref.watch(meProvider).value;
    bool can(String code) => me?.can(code) ?? false;
    return PushPromptTrigger(
      child: Scaffold(
        appBar: AtolAppBar(
          title: config.appName,
          actions: homeAppBarActions(context, ref),
        ),
        body: Column(
          children: [
            const OfflineBanner(),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  Text(
                    l.home_greeting(name.isEmpty ? config.appName : name),
                    style: t.headlineSmall,
                  ),
                  const SizedBox(height: 8),
                  const LanguageSwitch(),
                  const OutboxStatusBar(),
                  const SizedBox(height: 16),
                  if (can('tasks.view'))
                    _Tile(
                      icon: Icons.task_alt,
                      label: l.tasks_title,
                      onTap: () => context.push(Routes.tasks),
                    ),
                  if (can('wa.inbox'))
                    _Tile(
                      icon: Icons.forum_outlined,
                      label: l.wa_title,
                      onTap: () => context.push(Routes.whatsapp),
                    ),
                  if (can('enquiries.view') || can('placements.view'))
                    _Tile(
                      icon: Icons.list_alt,
                      label: l.team_requirements_title,
                      onTap: () => context.push(Routes.requirements),
                    ),
                  if (can('enquiries.view'))
                    _Tile(
                      icon: Icons.help_outline,
                      label: l.team_enquiries_title,
                      onTap: () => context.push(Routes.enquiries),
                    ),
                  if (me?.canPostEnquiry ?? false)
                    _Tile(
                      icon: Icons.add_circle_outline,
                      label: l.enq_new_button,
                      onTap: () => context.push(Routes.enquiryNew),
                    ),
                  if (can('finder.view'))
                    _Tile(
                      icon: Icons.manage_search,
                      label: l.finder_title,
                      onTap: () => context.push(Routes.vendors),
                    ),
                  if (can('ownfleet.update'))
                    _Tile(
                      icon: Icons.local_shipping_outlined,
                      label: l.fleet_title,
                      onTap: () => context.push(Routes.fleet),
                    ),
                  if (can('maps.view'))
                    _Tile(
                      icon: Icons.map_outlined,
                      label: l.map_title,
                      onTap: () => context.push(Routes.map),
                    ),
                  _Tile(
                    icon: Icons.campaign_outlined,
                    label: unread > 0
                        ? '${l.ann_title}  (${l.ann_new_count(unread)})'
                        : l.ann_title,
                    onTap: () => context.push(Routes.announcements),
                  ),
                  _Tile(
                    icon: Icons.help_outline,
                    label: l.help_title,
                    onTap: () => context.push(Routes.help),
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

class _Tile extends StatelessWidget {
  const _Tile({required this.icon, required this.label, required this.onTap});

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 12),
    child: Card(
      margin: EdgeInsets.zero,
      clipBehavior: Clip.antiAlias,
      child: Semantics(
        button: true,
        label: label,
        excludeSemantics: true,
        child: InkWell(
          onTap: onTap,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 72),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              child: Row(
                children: [
                  Icon(icon, size: 32, color: AtolColors.blue),
                  const SizedBox(width: 16),
                  Expanded(
                    child: Text(
                      label,
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                  ),
                  const Icon(Icons.chevron_right),
                ],
              ),
            ),
          ),
        ),
      ),
    ),
  );
}
