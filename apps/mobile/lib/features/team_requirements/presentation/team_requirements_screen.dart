import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/last_updated_note.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/priority_chip.dart';
import 'package:atol_mobile/core/widgets/skeleton_list.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/core/widgets/status_chip.dart';
import 'package:atol_mobile/features/profile/application/me_providers.dart';
import 'package:atol_mobile/features/requirements/presentation/requirement_widgets.dart';
import 'package:atol_mobile/features/team_requirements/data/team_providers.dart';
import 'package:atol_mobile/features/team_requirements/data/team_requirements_repository.dart';
import 'package:atol_mobile/features/team_requirements/domain/team_requirement.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Team "my requirements" (ATOL-320) and, with [enquiriesOnly], the enquiry
/// list with a quick-post button (ATOL-313). The server returns only the
/// caller's branch.
class TeamRequirementsScreen extends ConsumerWidget {
  const TeamRequirementsScreen({this.enquiriesOnly = false, super.key});

  final bool enquiriesOnly;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final provider = enquiriesOnly
        ? teamEnquiriesProvider
        : teamRequirementsProvider;
    final data = ref.watch(provider);
    return Scaffold(
      appBar: AtolAppBar(
        title: enquiriesOnly
            ? l.team_enquiries_title
            : l.team_requirements_title,
      ),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () async {
                ref.invalidate(provider);
                try {
                  await ref.read(provider.future);
                } on Object {
                  // The list shows its own error state.
                }
              },
              child: data.when(
                loading: () =>
                    const SingleChildScrollView(child: SkeletonList()),
                error: (e, _) => LayoutBuilder(
                  builder: (context, c) => SingleChildScrollView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    child: SizedBox(
                      height: c.maxHeight,
                      child: failureFrom(e) is ForbiddenFailure
                          ? const ForbiddenView()
                          : ErrorView(
                              failure: failureFrom(e),
                              onRetry: () => ref.invalidate(provider),
                            ),
                    ),
                  ),
                ),
                data: (r) => TeamRequirementsList(
                  result: r,
                  enquiriesOnly: enquiriesOnly,
                  onNew: () => context.push(Routes.enquiryNew),
                  canPost: ref.watch(meProvider).value?.canPostEnquiry ?? false,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// List body (also pumped directly in tests).
class TeamRequirementsList extends StatelessWidget {
  const TeamRequirementsList({
    required this.result,
    required this.enquiriesOnly,
    required this.onNew,
    this.canPost = true,
    super.key,
  });

  final TeamRequirementsResult result;
  final bool enquiriesOnly;
  final VoidCallback onNew;

  /// The user holds `enquiries.create` and `enquiries.post`; without them
  /// the button is not shown (the server would refuse).
  final bool canPost;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final items = result.items;
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.all(16),
      children: [
        if (enquiriesOnly && canPost) ...[
          BigButton(
            label: l.enq_new_button,
            icon: Icons.add_circle_outline,
            onPressed: onNew,
          ),
          const SizedBox(height: 12),
        ],
        if (result.fromCache) LastUpdatedNote(updatedAt: result.updatedAt),
        if (result.partialFailure)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Row(
              children: [
                const Icon(Icons.warning_amber, color: AtolColors.warningText),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    l.state_partial_failed,
                    style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                      color: AtolColors.warningText,
                    ),
                  ),
                ),
              ],
            ),
          ),
        if (items.isEmpty)
          SizedBox(
            height: 320,
            child: EmptyView(
              title: l.team_empty_title,
              body: l.team_empty_body,
              icon: Icons.local_shipping_outlined,
            ),
          )
        else
          for (final r in items)
            Padding(
              padding: const EdgeInsets.only(top: 12),
              child: TeamRequirementCard(item: r),
            ),
      ],
    );
  }
}

class TeamRequirementCard extends StatelessWidget {
  const TeamRequirementCard({required this.item, super.key});

  final TeamRequirement item;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(
                  item.isEnquiry ? Icons.help_outline : Icons.local_shipping,
                  size: 20,
                  color: AtolColors.neutral,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    '${item.isEnquiry ? l.team_kind_enquiry : l.team_kind_placement}  ${item.number}',
                    style: t.labelLarge?.copyWith(
                      color: AtolColors.textSecondary,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 4),
            RouteHeading(origin: item.origin, destination: item.destination),
            if (item.moreLines > 0)
              Text(
                l.req_more_lines(item.moreLines),
                style: t.bodySmall?.copyWith(color: AtolColors.textSecondary),
              ),
            const SizedBox(height: 4),
            Text(
              l.req_vehicles_of_type(item.qty, item.vehicleType),
              style: t.bodyMedium,
            ),
            if (item.client != null)
              MetaLine(icon: Icons.business, text: item.client!),
            if (item.at != null)
              MetaLine(
                icon: Icons.event,
                text: l.req_loading_on(
                  '${AtolDates.date(item.at!)} ${AtolDates.timeOf(context, item.at!)}',
                ),
              ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                StatusChip(entity: item.entity, status: item.status),
                PriorityChip(priority: item.priority),
              ],
            ),
            const SizedBox(height: 12),
            BigButton(
              label: l.assist_title,
              icon: Icons.edit_note,
              outlined: true,
              onPressed: () => context.push(
                Routes.assisted(
                  item.isEnquiry ? 'enquiry' : 'placement',
                  item.id,
                ),
                extra: item,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
