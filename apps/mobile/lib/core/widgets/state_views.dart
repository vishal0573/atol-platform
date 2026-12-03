import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';

/// Shared layout for empty / error / forbidden states: icon, title, body and
/// an optional action, centred and scrollable (safe at 130% text scale).
class _StateLayout extends StatelessWidget {
  const _StateLayout({
    required this.icon,
    required this.color,
    required this.title,
    this.body,
    this.actionLabel,
    this.onAction,
  });

  final IconData icon;
  final Color color;
  final String title;
  final String? body;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ExcludeSemantics(child: Icon(icon, size: 72, color: color)),
            const SizedBox(height: 16),
            Semantics(
              container: true,
              liveRegion: true,
              child: Column(
                children: [
                  Text(title, style: t.titleLarge, textAlign: TextAlign.center),
                  if (body != null) ...[
                    const SizedBox(height: 8),
                    Text(
                      body!,
                      style: t.bodyMedium,
                      textAlign: TextAlign.center,
                    ),
                  ],
                ],
              ),
            ),
            if (actionLabel != null && onAction != null) ...[
              const SizedBox(height: 24),
              BigButton(
                label: actionLabel!,
                icon: Icons.refresh,
                onPressed: onAction,
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class EmptyView extends StatelessWidget {
  const EmptyView({
    required this.title,
    this.body,
    this.icon = Icons.inbox_outlined,
    this.actionLabel,
    this.onAction,
    super.key,
  });

  final String title;
  final String? body;
  final IconData icon;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) => _StateLayout(
    icon: icon,
    color: AtolColors.neutral,
    title: title,
    body: body,
    actionLabel: actionLabel,
    onAction: onAction,
  );
}

/// Error state with a retry button. Pass the typed [failure] so the message
/// is localised by error code; offline failures get an offline icon.
class ErrorView extends StatelessWidget {
  const ErrorView({required this.failure, this.onRetry, super.key});

  final Failure failure;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final offline = failure is NetworkFailure;
    return _StateLayout(
      icon: offline ? Icons.cloud_off : Icons.error_outline,
      color: offline ? AtolColors.neutral : AtolColors.danger,
      title: offline ? l.err_network : l.state_error_title,
      body: offline ? null : failureMessage(l, failure),
      actionLabel: onRetry == null ? null : l.common_retry,
      onAction: onRetry,
    );
  }
}

/// Permission-denied state (HTTP 403).
class ForbiddenView extends StatelessWidget {
  const ForbiddenView({super.key});

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return _StateLayout(
      icon: Icons.lock_outline,
      color: AtolColors.warning,
      title: l.state_forbidden_title,
      body: l.state_forbidden_body,
    );
  }
}
