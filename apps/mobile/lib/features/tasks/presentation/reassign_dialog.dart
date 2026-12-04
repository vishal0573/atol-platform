import 'dart:async';

import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/features/tasks/data/tasks_providers.dart';
import 'package:atol_mobile/features/tasks/domain/task_models.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// The person and reason picked in [ReassignDialog].
typedef ReassignChoice = ({TaskPerson person, String reason});

const minReassignReason = 5;

/// Pick a colleague and say why (M-ESC-03). Returns null when cancelled.
class ReassignDialog extends ConsumerStatefulWidget {
  const ReassignDialog({super.key});

  @override
  ConsumerState<ReassignDialog> createState() => _ReassignDialogState();
}

class _ReassignDialogState extends ConsumerState<ReassignDialog> {
  final _search = TextEditingController();
  final _reason = TextEditingController();
  Timer? _debounce;
  List<TaskPerson> _people = const [];
  TaskPerson? _picked;
  bool _loading = true;
  String? _loadError;
  String? _error;

  @override
  void initState() {
    super.initState();
    unawaited(_load(''));
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _search.dispose();
    _reason.dispose();
    super.dispose();
  }

  Future<void> _load(String q) async {
    setState(() {
      _loading = true;
      _loadError = null;
    });
    try {
      final r = await ref.read(tasksRepositoryProvider).searchPeople(q);
      if (mounted) setState(() => _people = r);
    } on Failure catch (f) {
      if (mounted) {
        setState(
          () => _loadError = failureMessage(AppLocalizations.of(context), f),
        );
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _onSearch(String v) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 400), () => _load(v));
  }

  void _confirm() {
    final l = AppLocalizations.of(context);
    if (_picked == null) {
      setState(() => _error = l.task_reassign_pick_required);
      return;
    }
    final reason = _reason.text.trim();
    if (reason.length < minReassignReason) {
      setState(() => _error = l.task_reassign_reason_required);
      return;
    }
    Navigator.pop<ReassignChoice>(context, (person: _picked!, reason: reason));
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return AlertDialog(
      title: Text(l.task_reassign_title),
      content: SizedBox(
        width: double.maxFinite,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              TextField(
                key: const Key('reassignSearch'),
                controller: _search,
                onChanged: _onSearch,
                decoration: InputDecoration(
                  labelText: l.task_reassign_search,
                  prefixIcon: const Icon(Icons.search),
                ),
              ),
              const SizedBox(height: 8),
              if (_loading)
                const Padding(
                  padding: EdgeInsets.all(16),
                  child: Center(child: CircularProgressIndicator()),
                )
              else if (_loadError != null)
                Text(
                  _loadError!,
                  style: const TextStyle(color: AtolColors.danger),
                )
              else if (_people.isEmpty)
                Padding(
                  padding: const EdgeInsets.all(16),
                  child: Text(l.task_reassign_none),
                )
              else
                RadioGroup<String>(
                  groupValue: _picked?.id,
                  onChanged: (id) => setState(() {
                    _picked = _people.firstWhere((p) => p.id == id);
                    _error = null;
                  }),
                  child: Column(
                    children: [
                      for (final p in _people)
                        RadioListTile<String>(
                          key: Key('person-${p.id}'),
                          value: p.id,
                          title: Text(p.name),
                          subtitle: p.designation == null
                              ? null
                              : Text(p.designation!),
                        ),
                    ],
                  ),
                ),
              const SizedBox(height: 8),
              TextField(
                key: const Key('reassignReason'),
                controller: _reason,
                maxLength: 300,
                maxLines: 2,
                decoration: InputDecoration(labelText: l.task_reassign_reason),
              ),
              if (_error != null)
                Semantics(
                  liveRegion: true,
                  child: Text(
                    _error!,
                    style: const TextStyle(color: AtolColors.danger),
                  ),
                ),
            ],
          ),
        ),
      ),
      actions: [
        TextButton(
          style: TextButton.styleFrom(minimumSize: const Size(64, 48)),
          onPressed: () => Navigator.pop(context),
          child: Text(l.common_cancel),
        ),
        FilledButton(
          style: FilledButton.styleFrom(minimumSize: const Size(64, 48)),
          onPressed: _confirm,
          child: Text(l.task_reassign_confirm),
        ),
      ],
    );
  }
}
