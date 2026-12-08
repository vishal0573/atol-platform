import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/home_actions.dart';
import 'package:atol_mobile/core/widgets/language_switch.dart';
import 'package:atol_mobile/core/widgets/last_updated_note.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/shortcut_tile.dart';
import 'package:atol_mobile/core/widgets/skeleton_list.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/features/announcements/data/announcements_providers.dart';
import 'package:atol_mobile/features/approvals/data/approvals_providers.dart';
import 'package:atol_mobile/features/auth/application/session_controller.dart';
import 'package:atol_mobile/features/briefing/data/briefing_providers.dart';
import 'package:atol_mobile/features/briefing/presentation/briefing_card.dart';
import 'package:atol_mobile/features/dashboard/data/dashboard_providers.dart';
import 'package:atol_mobile/features/dashboard/domain/management_dashboard.dart';
import 'package:atol_mobile/features/dashboard/presentation/dashboard_widgets.dart';
import 'package:atol_mobile/features/dashboard/presentation/red_items.dart';
import 'package:atol_mobile/features/email/data/email_providers.dart';
import 'package:atol_mobile/features/email/presentation/email_card.dart';
import 'package:atol_mobile/features/notifications/presentation/push_prompt_trigger.dart';
import 'package:atol_mobile/features/outbox/presentation/outbox_status_bar.dart';
import 'package:atol_mobile/features/profile/application/me_providers.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Management overview (M-DSH-01/02): the daily briefing first (ATOL-514),
/// then red items, KPI tiles and funnels on one screen (ATOL-519), unanswered
/// emails (ATOL-509) and the task list. Each block loads on its own, so a
/// missing mailbox or AI never blanks the figures. Saved copies show with
/// their "last updated" time when offline.
class ManagementHomeScreen extends ConsumerWidget {
  const ManagementHomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final config = ref.watch(flavorConfigProvider);
    final name = (ref.watch(sessionControllerProvider).userName ?? '').trim();
    final dash = ref.watch(managementDashboardProvider);
    final unread = ref.watch(unreadAnnouncementsProvider);
    // Menus follow what the server says I may do (permissions of `/me`); the
    // Users menu is for administrators only.
    final me = ref.watch(meProvider).value;
    // Anyone who may decide any approval kind (vendor, blacklist, deadline
    // extension, costlier quote) gets the tile; the server says so in `/me`.
    final canApprove = me?.canDecideApprovals ?? false;
    final isAdmin = me?.isAdmin ?? false;
    final waiting = canApprove
        ? ref.watch(pendingApprovalsProvider).value?.value.items.length ?? 0
        : 0;
    final t = Theme.of(context).textTheme;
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
              child: RefreshIndicator(
                onRefresh: () async {
                  ref
                    ..invalidate(managementDashboardProvider)
                    ..invalidate(briefingProvider)
                    ..invalidate(emailDigestProvider);
                  try {
                    await ref.read(managementDashboardProvider.future);
                  } on Object {
                    // The block shows its own error state.
                  }
                },
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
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
                    const BriefingCard(),
                    ...dash.when(
                      loading: () => const [SkeletonList()],
                      error: (e, _) => [
                        SizedBox(
                          height: 360,
                          child: failureFrom(e) is ForbiddenFailure
                              ? const ForbiddenView()
                              : ErrorView(
                                  failure: failureFrom(e),
                                  onRetry: () => ref.invalidate(
                                    managementDashboardProvider,
                                  ),
                                ),
                        ),
                      ],
                      data: (cached) => _figures(context, cached),
                    ),
                    const SizedBox(height: 24),
                    const EmailCard(),
                    const SizedBox(height: 16),
                    if (me?.can('tasks.view') ?? false) ...[
                      BigButton(
                        label: l.tasks_title,
                        icon: Icons.task_alt,
                        onPressed: () => context.push(Routes.tasks),
                      ),
                      const SizedBox(height: 12),
                    ],
                    ShortcutGrid(
                      children: [
                        if (canApprove)
                          ShortcutTile(
                            label: l.apr_title,
                            icon: Icons.fact_check_outlined,
                            badge: waiting > 0
                                ? l.apr_waiting_badge(waiting)
                                : null,
                            onTap: () => context.push(Routes.approvals),
                          ),
                        if (isAdmin)
                          ShortcutTile(
                            label: l.usr_title,
                            icon: Icons.manage_accounts_outlined,
                            onTap: () => context.push(Routes.users),
                          ),
                        ShortcutTile(
                          label: l.ann_title,
                          icon: Icons.campaign_outlined,
                          badge: unread > 0 ? l.ann_new_count(unread) : null,
                          onTap: () => context.push(Routes.announcements),
                        ),
                        ShortcutTile(
                          label: l.help_title,
                          icon: Icons.help_outline,
                          onTap: () => context.push(Routes.help),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  List<Widget> _figures(BuildContext context, Cached<ManagementDashboard> c) {
    final l = AppLocalizations.of(context);
    final d = c.value;
    final t = Theme.of(context).textTheme;
    final from = d.periodFrom;
    final to = d.periodTo;
    return [
      if (c.fromCache) LastUpdatedNote(updatedAt: c.updatedAt),
      SectionTitle(l.red_title, icon: Icons.warning_amber_rounded),
      RedItemsSection(groups: d.redItems),
      SectionTitle(l.kpi_title, icon: Icons.dashboard_outlined),
      if (from != null && to != null)
        Padding(
          padding: const EdgeInsets.only(bottom: 8),
          child: Text(
            l.kpi_period(AtolDates.date(from), AtolDates.date(to)),
            style: t.bodySmall?.copyWith(color: AtolColors.textSecondary),
          ),
        ),
      KpiGrid(tiles: d.tiles),
      if (d.enquiryFunnel != null) ...[
        SectionTitle(l.funnel_enquiry_title, icon: Icons.filter_alt_outlined),
        EnquiryFunnelBars(funnel: d.enquiryFunnel!),
      ],
      if (d.placementFunnel != null) ...[
        SectionTitle(
          l.funnel_placement_title,
          icon: Icons.local_shipping_outlined,
        ),
        PlacementFunnelBars(funnel: d.placementFunnel!),
      ],
    ];
  }
}
