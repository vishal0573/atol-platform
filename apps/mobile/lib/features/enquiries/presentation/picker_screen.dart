import 'dart:async';

import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/features/enquiries/domain/pick_option.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';

typedef PickSearch = Future<List<PickOption>> Function(String query);

/// Opens the full-screen search picker and returns the chosen option.
Future<PickOption?> pickOption(
  BuildContext context, {
  required String title,
  required PickSearch search,
  String? hint,
}) => Navigator.of(context).push<PickOption>(
  MaterialPageRoute(
    fullscreenDialog: true,
    builder: (_) => PickerScreen(title: title, search: search, hint: hint),
  ),
);

/// Search box plus results. Typing is debounced (300 ms); the search matches
/// names, aliases and Hindi spellings on the server.
class PickerScreen extends StatefulWidget {
  const PickerScreen({
    required this.title,
    required this.search,
    this.hint,
    this.debounce = const Duration(milliseconds: 300),
    super.key,
  });

  final String title;
  final PickSearch search;
  final String? hint;
  final Duration debounce;

  @override
  State<PickerScreen> createState() => _PickerScreenState();
}

class _PickerScreenState extends State<PickerScreen> {
  final _q = TextEditingController();
  Timer? _timer;
  int _seq = 0;
  bool _loading = true;
  Object? _error;
  List<PickOption> _items = const [];

  @override
  void initState() {
    super.initState();
    unawaited(_run(''));
  }

  @override
  void dispose() {
    _timer?.cancel();
    _q.dispose();
    super.dispose();
  }

  void _onChanged(String v) {
    _timer?.cancel();
    _timer = Timer(widget.debounce, () => _run(v));
  }

  Future<void> _run(String q) async {
    final seq = ++_seq;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final items = await widget.search(q);
      if (!mounted || seq != _seq) return;
      setState(() {
        _items = items;
        _loading = false;
      });
    } on Object catch (e) {
      if (!mounted || seq != _seq) return;
      setState(() {
        _error = e;
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Scaffold(
      appBar: AtolAppBar(title: widget.title),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(16),
            child: TextField(
              controller: _q,
              autofocus: true,
              textInputAction: TextInputAction.search,
              onChanged: _onChanged,
              decoration: InputDecoration(
                labelText: l.picker_search,
                hintText: widget.hint,
                prefixIcon: const Icon(Icons.search),
                suffixIcon: _loading
                    ? const Padding(
                        padding: EdgeInsets.all(14),
                        child: SizedBox.square(
                          dimension: 20,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        ),
                      )
                    : null,
              ),
            ),
          ),
          Expanded(child: _body(l)),
        ],
      ),
    );
  }

  Widget _body(AppLocalizations l) {
    if (_error != null) {
      return ErrorView(
        failure: failureFrom(_error!),
        onRetry: () => _run(_q.text),
      );
    }
    if (!_loading && _items.isEmpty) {
      return EmptyView(
        title: l.picker_no_results,
        body: l.picker_no_results_body,
        icon: Icons.search_off,
      );
    }
    return ListView.separated(
      itemCount: _items.length,
      separatorBuilder: (_, _) => const Divider(height: 1),
      itemBuilder: (context, i) {
        final o = _items[i];
        return ListTile(
          minVerticalPadding: 12,
          title: Text(o.label, style: Theme.of(context).textTheme.titleMedium),
          subtitle: o.subtitle == null || o.subtitle!.isEmpty
              ? null
              : Text(
                  o.subtitle!,
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: AtolColors.textSecondary,
                  ),
                ),
          onTap: () => Navigator.of(context).pop(o),
        );
      },
    );
  }
}
