import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';

/// Stand-in for a deep-link target that is not built yet.
class PlaceholderScreen extends StatelessWidget {
  const PlaceholderScreen({required this.id, super.key});

  final String id;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(id)),
      body: EmptyView(title: l.state_empty_title),
    );
  }
}
