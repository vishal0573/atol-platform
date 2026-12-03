import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/widgets/last_updated_note.dart';
import 'package:atol_mobile/core/widgets/skeleton_list.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// The standard body of a screen that shows one saved-or-fresh answer:
/// loading skeleton, error with retry, permission-denied, pull to refresh and
/// the "last updated" note when the answer comes from the phone.
class CachedAsyncView<T> extends StatelessWidget {
  const CachedAsyncView({
    required this.value,
    required this.onRefresh,
    required this.builder,
    super.key,
  });

  final AsyncValue<Cached<T>> value;

  /// Invalidates the provider; the view awaits nothing itself.
  final Future<void> Function() onRefresh;

  /// Content list for the data state (placed inside a scrollable).
  final Widget Function(BuildContext context, T data) builder;

  @override
  Widget build(BuildContext context) => RefreshIndicator(
    onRefresh: onRefresh,
    child: value.when(
      loading: () => const SingleChildScrollView(child: SkeletonList()),
      error: (e, _) => LayoutBuilder(
        builder: (context, c) => SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          child: SizedBox(
            height: c.maxHeight,
            child: failureFrom(e) is ForbiddenFailure
                ? const ForbiddenView()
                : ErrorView(failure: failureFrom(e), onRetry: onRefresh),
          ),
        ),
      ),
      data: (cached) => ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.all(16),
        children: [
          if (cached.fromCache) LastUpdatedNote(updatedAt: cached.updatedAt),
          builder(context, cached.value),
        ],
      ),
    ),
  );
}
