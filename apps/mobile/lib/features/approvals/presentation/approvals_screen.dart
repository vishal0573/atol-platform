import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/last_updated_note.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/skeleton_list.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/features/approvals/data/approvals_providers.dart';
import 'package:atol_mobile/features/approvals/domain/approval_models.dart';
import 'package:atol_mobile/features/approvals/presentation/approval_widgets.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Approval queue (M-APR-01): everything waiting for my decision in my
/// scope, oldest first. The server decides what is in scope.
class ApprovalsScreen extends ConsumerWidget {
  const ApprovalsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final l = AppLocalizations.of(context);
    final list = ref.watch(pendingApprovalsProvider);
    return Scaffold(
      appBar: AtolAppBar(title: l.apr_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () async {
                ref.invalidate(pendingApprovalsProvider);
                try {
                  await ref.read(pendingApprovalsProvider.future);
                } on Object {
                  // The list shows its own error state.
                }
              },
              child: list.when(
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
                              onRetry: () =>
                                  ref.invalidate(pendingApprovalsProvider),
                            ),
                    ),
                  ),
                ),
                data: (cached) => ApprovalsList(
                  items: cached.value.items,
                  cappedAt: cached.value.cappedAt,
                  fromCache: cached.fromCache,
                  updatedAt: cached.updatedAt,
                  now: DateTime.now(),
                  onOpen: (a) => context.push(Routes.approvalDetail, extra: a),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Body of the queue (also pumped directly in tests).
class ApprovalsList extends StatelessWidget {
  const ApprovalsList({
    required this.items,
    required this.now,
    required this.onOpen,
    this.fromCache = false,
    this.updatedAt,
    this.cappedAt,
    super.key,
  });

  final List<PendingApproval> items;
  final DateTime now;
  final bool fromCache;
  final DateTime? updatedAt;

  /// Set when the server sent only the newest N of each kind.
  final int? cappedAt;
  final void Function(PendingApproval) onOpen;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final sorted = [...items]
      ..sort((a, b) => a.requestedAt.compareTo(b.requestedAt));
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.all(16),
      children: [
        if (fromCache) LastUpdatedNote(updatedAt: updatedAt),
        if (sorted.isEmpty)
          SizedBox(
            height: 320,
            child: EmptyView(
              title: l.apr_empty_title,
              body: l.apr_empty_body,
              icon: Icons.fact_check_outlined,
            ),
          )
        else ...[
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: Text(
              l.apr_count(sorted.length),
              style: Theme.of(context).textTheme.titleMedium,
            ),
          ),
          if (cappedAt case final n?)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Row(
                key: const Key('approvals-capped'),
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(Icons.info_outline, size: 20),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      l.apr_capped(n),
                      style: Theme.of(context).textTheme.bodyMedium,
                    ),
                  ),
                ],
              ),
            ),
          for (final a in sorted)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: ApprovalCard(
                approval: a,
                now: now,
                onTap: () => onOpen(a),
              ),
            ),
        ],
      ],
    );
  }
}
