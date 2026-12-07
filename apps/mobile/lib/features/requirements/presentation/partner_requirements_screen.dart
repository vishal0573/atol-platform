import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/home_actions.dart';
import 'package:atol_mobile/core/widgets/language_switch.dart';
import 'package:atol_mobile/core/widgets/last_updated_note.dart';
import 'package:atol_mobile/core/widgets/not_sent_chip.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/priority_chip.dart';
import 'package:atol_mobile/core/widgets/shortcut_tile.dart';
import 'package:atol_mobile/core/widgets/skeleton_list.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/core/widgets/status_chip.dart';
import 'package:atol_mobile/features/announcements/data/announcements_providers.dart';
import 'package:atol_mobile/features/auth/application/session_controller.dart';
import 'package:atol_mobile/features/fleet/data/partner_vehicle_providers.dart';
import 'package:atol_mobile/features/notifications/presentation/push_prompt_trigger.dart';
import 'package:atol_mobile/features/outbox/presentation/outbox_status_bar.dart';
import 'package:atol_mobile/features/requirements/data/requirements_providers.dart';
import 'package:atol_mobile/features/requirements/domain/vendor_requirement.dart';
import 'package:atol_mobile/features/requirements/presentation/requirement_widgets.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Partner home (ATOL-319): requirements sent to this vendor, newest first.
/// The list is saved on the phone, so it still opens without a network.
class PartnerRequirementsScreen extends ConsumerWidget {
  const PartnerRequirementsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final config = ref.watch(flavorConfigProvider);
    final name = (ref.watch(sessionControllerProvider).userName ?? '').trim();
    final unsent = ref.watch(unsentEntriesProvider).value ?? const [];
    final list = ref.watch(vendorRequirementsProvider);
    final unread = ref.watch(unreadAnnouncementsProvider);
    // "My vehicles" is for partners who own vehicles; hidden only once the
    // (saved or fresh) list is known to be empty.
    final ownsVehicles =
        ref.watch(partnerVehiclesProvider).value?.value.isNotEmpty ?? true;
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
                  ref.invalidate(vendorRequirementsProvider);
                  try {
                    await ref.read(vendorRequirementsProvider.future);
                  } on Object {
                    // The list shows its own error state.
                  }
                },
                child: CustomScrollView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  slivers: [
                    SliverToBoxAdapter(
                      child: Padding(
                        padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              l.home_greeting(
                                name.isEmpty ? config.appName : name,
                              ),
                              style: Theme.of(context).textTheme.headlineSmall,
                            ),
                            const SizedBox(height: 8),
                            const LanguageSwitch(),
                            const OutboxStatusBar(),
                            const SizedBox(height: 12),
                            ShortcutGrid(
                              children: [
                                ShortcutTile(
                                  label: l.quotes_title,
                                  icon: Icons.request_quote_outlined,
                                  onTap: () => context.push(Routes.myQuotes),
                                ),
                                if (ownsVehicles)
                                  ShortcutTile(
                                    label: l.avail_title,
                                    icon: Icons.local_shipping_outlined,
                                    onTap: () =>
                                        context.push(Routes.myVehicles),
                                  ),
                                ShortcutTile(
                                  label: l.score_title,
                                  icon: Icons.emoji_events_outlined,
                                  onTap: () => context.push(Routes.score),
                                ),
                                ShortcutTile(
                                  label: l.ann_title,
                                  icon: Icons.campaign_outlined,
                                  badge: unread > 0
                                      ? l.ann_new_count(unread)
                                      : null,
                                  onTap: () =>
                                      context.push(Routes.announcements),
                                ),
                                ShortcutTile(
                                  label: l.help_title,
                                  icon: Icons.help_outline,
                                  onTap: () => context.push(Routes.help),
                                ),
                              ],
                            ),
                            const SizedBox(height: 12),
                            Text(
                              l.req_list_title,
                              style: Theme.of(context).textTheme.titleLarge,
                            ),
                          ],
                        ),
                      ),
                    ),
                    ...list.when(
                      loading: () => [
                        const SliverToBoxAdapter(child: SkeletonList()),
                      ],
                      error: (e, _) => [
                        SliverFillRemaining(
                          hasScrollBody: false,
                          child: failureFrom(e) is ForbiddenFailure
                              ? const ForbiddenView()
                              : ErrorView(
                                  failure: failureFrom(e),
                                  onRetry: () => ref.invalidate(
                                    vendorRequirementsProvider,
                                  ),
                                ),
                        ),
                      ],
                      data: (cached) => [
                        if (cached.fromCache)
                          SliverToBoxAdapter(
                            child: LastUpdatedNote(updatedAt: cached.updatedAt),
                          ),
                        if (cached.value.isEmpty)
                          SliverFillRemaining(
                            hasScrollBody: false,
                            child: EmptyView(
                              title: l.req_empty_title,
                              body: l.req_empty_body,
                              icon: Icons.local_shipping_outlined,
                            ),
                          )
                        else
                          SliverPadding(
                            padding: const EdgeInsets.all(16),
                            sliver: SliverList.separated(
                              itemCount: cached.value.length,
                              separatorBuilder: (_, _) =>
                                  const SizedBox(height: 12),
                              itemBuilder: (context, i) {
                                final r = cached.value[i];
                                final notSent = unsent.any(
                                  (e) => e.path.contains(
                                    '/placement/${r.id}/',
                                  ),
                                );
                                return RequirementCard(
                                  item: r,
                                  notSent: notSent,
                                  onTap: () => context.push(
                                    Routes.requirement(r.pathKind, r.id),
                                  ),
                                );
                              },
                            ),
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
}

class RequirementCard extends StatelessWidget {
  const RequirementCard({
    required this.item,
    required this.onTap,
    this.notSent = false,
    super.key,
  });

  final VendorRequirementSummary item;
  final VoidCallback onTap;
  final bool notSent;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final first = item.first;
    final deadline = item.quoteDeadlineAt;
    final loading = item.loadingAt;
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 56),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (!item.opened)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Row(
                      children: [
                        const Icon(
                          Icons.fiber_new,
                          size: 24,
                          color: AtolColors.blue,
                        ),
                        const SizedBox(width: 6),
                        Text(
                          l.req_new,
                          style: t.labelLarge?.copyWith(
                            color: AtolColors.blue,
                          ),
                        ),
                      ],
                    ),
                  ),
                if (first != null)
                  RouteHeading(
                    origin: first.origin,
                    destination: first.destination,
                  ),
                if (item.lines.length > 1)
                  Text(
                    l.req_more_lines(item.lines.length - 1),
                    style: t.bodySmall?.copyWith(
                      color: AtolColors.textSecondary,
                    ),
                  ),
                const SizedBox(height: 4),
                Text(
                  first == null
                      ? l.unit_vehicles(item.totalQty)
                      : l.req_vehicles_of_type(
                          item.totalQty,
                          first.vehicleType,
                        ),
                  style: t.bodyMedium,
                ),
                if (loading != null)
                  MetaLine(
                    icon: Icons.event,
                    text: l.req_loading_on(dateTimeText(context, loading)),
                  ),
                if (deadline != null)
                  MetaLine(
                    icon: Icons.timer_outlined,
                    text: l.req_quote_by(dateTimeText(context, deadline)),
                  ),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    StatusChip(
                      entity: item.isEnquiry ? 'enquiry' : 'placement',
                      status: item.status,
                    ),
                    PriorityChip(priority: item.priority),
                    if (notSent) const NotSentChip(),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
