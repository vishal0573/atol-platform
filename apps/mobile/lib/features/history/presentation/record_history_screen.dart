import 'dart:async';

import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/skeleton_list.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/features/history/data/history_providers.dart';
import 'package:atol_mobile/features/history/domain/history_models.dart';
import 'package:atol_mobile/features/requirements/presentation/requirement_widgets.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Who changed what and when, newest first, for one record. [entity] is the
/// API name (`Task`, `Vendor`, `Client`, `Enquiry`, `Placement`, `Quote`).
class RecordHistoryScreen extends ConsumerStatefulWidget {
  const RecordHistoryScreen({
    required this.entity,
    required this.id,
    super.key,
  });

  final String entity;
  final String id;

  @override
  ConsumerState<RecordHistoryScreen> createState() => _State();
}

class _State extends ConsumerState<RecordHistoryScreen> {
  final _items = <HistoryEntry>[];
  String? _next;
  bool _loading = true;
  bool _loadingMore = false;
  Object? _error;

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  Future<void> _load({bool more = false}) async {
    if (more && _loadingMore) return;
    setState(() {
      if (more) {
        _loadingMore = true;
      } else {
        _loading = true;
        _error = null;
      }
    });
    try {
      final p = await ref
          .read(historyRepositoryProvider)
          .page(widget.entity, widget.id, cursor: more ? _next : null);
      if (!mounted) return;
      setState(() {
        if (!more) _items.clear();
        _items.addAll(p.items);
        _next = p.next;
      });
    } on Object catch (e) {
      if (!mounted) return;
      if (more) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              failureMessage(AppLocalizations.of(context), failureFrom(e)),
            ),
          ),
        );
      } else {
        setState(() => _error = e);
      }
    } finally {
      if (mounted) {
        setState(() {
          _loading = false;
          _loadingMore = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Scaffold(
      appBar: AtolAppBar(title: l.hist_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(child: _body(l)),
        ],
      ),
    );
  }

  Widget _body(AppLocalizations l) {
    if (_loading) return const SingleChildScrollView(child: SkeletonList());
    if (_error != null) {
      final f = failureFrom(_error!);
      if (f is ForbiddenFailure) return const ForbiddenView();
      if (f.code == 'NOT_FOUND') {
        return EmptyView(title: l.err_not_found, icon: Icons.search_off);
      }
      return ErrorView(failure: f, onRetry: _load);
    }
    return RefreshIndicator(
      onRefresh: _load,
      child: HistoryTimeline(
        entries: _items,
        hasMore: _next != null,
        loadingMore: _loadingMore,
        onMore: () => _load(more: true),
      ),
    );
  }
}

/// The timeline itself (also pumped directly in tests).
class HistoryTimeline extends StatelessWidget {
  const HistoryTimeline({
    required this.entries,
    this.hasMore = false,
    this.loadingMore = false,
    this.onMore,
    super.key,
  });

  final List<HistoryEntry> entries;
  final bool hasMore;
  final bool loadingMore;
  final VoidCallback? onMore;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    if (entries.isEmpty) {
      return LayoutBuilder(
        builder: (context, c) => SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          child: SizedBox(
            height: c.maxHeight,
            child: EmptyView(
              title: l.hist_empty_title,
              body: l.hist_empty_body,
              icon: Icons.history,
            ),
          ),
        ),
      );
    }
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
      children: [
        for (final e in entries) _EntryTile(entry: e),
        if (hasMore)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: BigButton(
              label: l.hist_more,
              icon: Icons.expand_more,
              outlined: true,
              loading: loadingMore,
              onPressed: onMore,
            ),
          ),
      ],
    );
  }
}

({IconData icon, Color color}) _look(HistoryAction a) => switch (a) {
  HistoryAction.create => (icon: Icons.add_circle, color: AtolColors.success),
  HistoryAction.update => (icon: Icons.edit, color: AtolColors.blueDark),
  HistoryAction.remove => (icon: Icons.cancel, color: AtolColors.danger),
  HistoryAction.approve => (
    icon: Icons.check_circle,
    color: AtolColors.success,
  ),
  HistoryAction.reject => (icon: Icons.cancel, color: AtolColors.danger),
  HistoryAction.other => (icon: Icons.circle, color: AtolColors.neutral),
};

String _actionText(AppLocalizations l, HistoryAction a) => switch (a) {
  HistoryAction.create => l.hist_action_create,
  HistoryAction.update => l.hist_action_update,
  HistoryAction.remove => l.hist_action_delete,
  HistoryAction.approve => l.hist_action_approve,
  HistoryAction.reject => l.hist_action_reject,
  HistoryAction.other => l.hist_action_other,
};

String _value(AppLocalizations l, Object? v) {
  if (v == null) return l.apr_value_empty;
  if (v is bool) return v ? l.apr_value_yes : l.apr_value_no;
  if (v is List) return v.map((e) => _value(l, e)).join(', ');
  if (v is Map) {
    return v.entries.map((e) => '${e.key}: ${_value(l, e.value)}').join('; ');
  }
  final s = v.toString();
  return s.isEmpty ? l.apr_value_empty : s;
}

class _EntryTile extends StatelessWidget {
  const _EntryTile({required this.entry});

  final HistoryEntry entry;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final look = _look(entry.action);
    return IntrinsicHeight(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SizedBox(
            width: 32,
            child: Column(
              children: [
                Icon(look.icon, color: look.color, size: 24),
                Expanded(
                  child: Container(width: 2, color: AtolColors.border),
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.only(bottom: 20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(_actionText(l, entry.action), style: t.titleMedium),
                  Text(
                    [
                      dateTimeText(context, entry.at),
                      if (entry.actorName != null) l.hist_by(entry.actorName!),
                    ].join(' - '),
                    style: t.bodyMedium?.copyWith(
                      color: AtolColors.textSecondary,
                    ),
                  ),
                  if (entry.reason != null)
                    Padding(
                      padding: const EdgeInsets.only(top: 4),
                      child: Text(entry.reason!, style: t.bodyMedium),
                    ),
                  for (final c in entry.changes)
                    Padding(
                      padding: const EdgeInsets.only(top: 4),
                      child: Text.rich(
                        TextSpan(
                          children: [
                            TextSpan(
                              text: '${c.field}: ',
                              style: t.bodyMedium?.copyWith(
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            TextSpan(
                              text: c.before == null
                                  ? l.hist_set_to(_value(l, c.after))
                                  : l.hist_from_to(
                                      _value(l, c.before),
                                      _value(l, c.after),
                                    ),
                              style: t.bodyMedium,
                            ),
                          ],
                        ),
                      ),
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
