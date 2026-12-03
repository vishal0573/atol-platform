import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/home_actions.dart';
import 'package:atol_mobile/core/widgets/language_switch.dart';
import 'package:atol_mobile/core/widgets/not_sent_chip.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/skeleton_list.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/core/widgets/status_chip.dart';
import 'package:atol_mobile/features/auth/application/session_controller.dart';
import 'package:atol_mobile/features/home/presentation/demo_requirements.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Post-login home for all three flavors: greeting, language switch and a
/// placeholder "My requirements" list built from DEMO data.
class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final config = ref.watch(flavorConfigProvider);
    final session = ref.watch(sessionControllerProvider);
    final name = (session.userName ?? '').trim();
    final unsent = ref.watch(unsentCountProvider).value ?? 0;
    final list = ref.watch(demoRequirementsProvider);
    return Scaffold(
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
                ref.invalidate(demoRequirementsProvider);
                await ref
                    .read(demoRequirementsProvider.future)
                    .catchError((_) => const <DemoRequirement>[]);
              },
              // One scroll view for header and list so large text never
              // overflows the screen.
              child: CustomScrollView(
                physics: const AlwaysScrollableScrollPhysics(),
                slivers: [
                  SliverToBoxAdapter(
                    child: _Header(
                      greeting: l.home_greeting(
                        name.isEmpty ? config.appName : name,
                      ),
                      unsent: unsent,
                      showTasks: config.flavor == Flavor.management,
                    ),
                  ),
                  ...list.when(
                    loading: () => [
                      const SliverToBoxAdapter(child: SkeletonList()),
                    ],
                    error: (e, _) => [
                      SliverFillRemaining(
                        hasScrollBody: false,
                        child: ErrorView(
                          failure: failureFrom(e),
                          onRetry: () =>
                              ref.invalidate(demoRequirementsProvider),
                        ),
                      ),
                    ],
                    data: (items) => items.isEmpty
                        ? [
                            SliverFillRemaining(
                              hasScrollBody: false,
                              child: EmptyView(
                                title: l.home_empty_title,
                                body: l.home_empty_body,
                              ),
                            ),
                          ]
                        : [_RequirementList(items: items)],
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _Header extends StatelessWidget {
  const _Header({
    required this.greeting,
    required this.unsent,
    this.showTasks = false,
  });

  final String greeting;
  final int unsent;
  final bool showTasks;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(greeting, style: t.headlineSmall),
          const SizedBox(height: 8),
          const LanguageSwitch(),
          if (unsent > 0) ...[
            const SizedBox(height: 12),
            Semantics(
              liveRegion: true,
              child: Text(
                l.outbox_pending_count(unsent),
                style: t.labelMedium,
              ),
            ),
          ],
          if (showTasks) ...[
            const SizedBox(height: 12),
            BigButton(
              label: l.tasks_title,
              icon: Icons.task_alt,
              onPressed: () => context.push(Routes.tasks),
            ),
          ],
          const SizedBox(height: 12),
          const _DemoBanner(),
          const SizedBox(height: 12),
          Text(l.home_requirements_title, style: t.titleLarge),
        ],
      ),
    );
  }
}

class _DemoBanner extends StatelessWidget {
  const _DemoBanner();

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Semantics(
      label: '${l.common_demo_data}. ${l.home_demo_banner}',
      excludeSemantics: true,
      child: Container(
        margin: const EdgeInsets.symmetric(horizontal: 16),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: AtolColors.warningTint,
          border: Border.all(color: AtolColors.warning),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Row(
          children: [
            const Icon(Icons.science_outlined, color: AtolColors.warningText),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                '${l.common_demo_data}: ${l.home_demo_banner}',
                style: Theme.of(context).textTheme.bodySmall?.copyWith(
                  color: AtolColors.warningText,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _RequirementList extends StatelessWidget {
  const _RequirementList({required this.items});

  final List<DemoRequirement> items;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return SliverPadding(
      padding: const EdgeInsets.all(16),
      sliver: SliverList.separated(
        itemCount: items.length,
        separatorBuilder: (_, _) => const SizedBox(height: 12),
        itemBuilder: (context, i) {
          final r = items[i];
          return Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    l.home_demo_route(r.from, r.to),
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  const SizedBox(height: 4),
                  Text(
                    '${r.vehicle}  |  ${l.home_demo_rate(Inr.format(r.rateRupees))}',
                    style: Theme.of(context).textTheme.bodyMedium,
                  ),
                  Text(
                    l.home_demo_due(AtolDates.date(r.quoteBy)),
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      StatusChip(entity: 'placement', status: r.status),
                      if (r.notSent) const NotSentChip(),
                    ],
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}
