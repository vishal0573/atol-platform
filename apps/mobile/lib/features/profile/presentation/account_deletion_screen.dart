import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/utils/formatters.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/skeleton_list.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/features/profile/application/account_deletion_providers.dart';
import 'package:atol_mobile/features/profile/domain/account_deletion.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Delete my account (Play Store requirement). One job: ask for deletion, or
/// cancel a request that is still waiting. Online only; never queued in the
/// outbox because the person must see whether it was accepted.
class AccountDeletionScreen extends ConsumerStatefulWidget {
  const AccountDeletionScreen({super.key});

  @override
  ConsumerState<AccountDeletionScreen> createState() =>
      _AccountDeletionScreenState();
}

class _AccountDeletionScreenState extends ConsumerState<AccountDeletionScreen> {
  final _reason = TextEditingController();

  /// A request is in flight: blocks a second tap.
  bool _busy = false;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _run(Future<void> Function() call, String doneMessage) async {
    if (_busy) return;
    final l = AppLocalizations.of(context);
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _busy = true);
    try {
      await call();
      messenger.showSnackBar(SnackBar(content: Text(doneMessage)));
    } on Object catch (e) {
      messenger.showSnackBar(
        SnackBar(content: Text(failureMessage(l, failureFrom(e)))),
      );
    } finally {
      // Show the real state either way (it may have changed on the server).
      ref.invalidate(accountDeletionProvider);
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _confirmAndRequest() async {
    if (_busy) return;
    final l = AppLocalizations.of(context);
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        icon: const Icon(
          Icons.warning_amber_rounded,
          color: AtolColors.danger,
          size: 36,
        ),
        title: Text(l.account_delete_confirm_title),
        content: Text(l.account_delete_confirm_body),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(l.common_cancel),
          ),
          TextButton(
            style: TextButton.styleFrom(foregroundColor: AtolColors.danger),
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(l.account_delete_confirm_yes),
          ),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    await _run(
      () => ref
          .read(accountDeletionRepositoryProvider)
          .request(reason: _reason.text),
      l.account_delete_requested,
    );
  }

  Future<void> _cancelRequest() => _run(
    () => ref.read(accountDeletionRepositoryProvider).cancel(),
    AppLocalizations.of(context).account_delete_cancelled,
  );

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final state = ref.watch(accountDeletionProvider);
    final offline = ref.watch(offlineProvider).value ?? false;
    return Scaffold(
      appBar: AtolAppBar(title: l.account_delete_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: state.when(
              loading: () => const SingleChildScrollView(child: SkeletonList()),
              error: (e, _) => ErrorView(
                failure: failureFrom(e),
                onRetry: () => ref.invalidate(accountDeletionProvider),
              ),
              data: (request) => ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  if (request != null && request.isPending)
                    _Pending(request: request)
                  else
                    _Explain(reason: _reason),
                  const SizedBox(height: 24),
                  if (offline) ...[
                    const _OfflineNote(),
                    const SizedBox(height: 16),
                  ],
                  if (request != null && request.isPending)
                    BigButton(
                      label: l.account_delete_cancel_button,
                      icon: Icons.undo,
                      outlined: true,
                      loading: _busy,
                      onPressed: offline ? null : _cancelRequest,
                    )
                  else
                    _DangerButton(
                      label: l.account_delete_button,
                      loading: _busy,
                      onPressed: offline ? null : _confirmAndRequest,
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

class _Explain extends StatelessWidget {
  const _Explain({required this.reason});

  final TextEditingController reason;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    Widget point(IconData icon, String text) => Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, color: AtolColors.blue),
          const SizedBox(width: 12),
          Expanded(child: Text(text, style: t.bodyLarge)),
        ],
      ),
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Center(
          child: ExcludeSemantics(
            child: Icon(
              Icons.person_remove_outlined,
              size: 56,
              color: AtolColors.danger,
            ),
          ),
        ),
        const SizedBox(height: 16),
        Text(l.account_delete_intro, style: t.titleMedium),
        point(Icons.delete_outline, l.account_delete_point_personal),
        point(Icons.folder_outlined, l.account_delete_point_business),
        point(Icons.logout, l.account_delete_point_logout),
        const SizedBox(height: 16),
        TextField(
          controller: reason,
          maxLength: 500,
          maxLines: 3,
          minLines: 2,
          textInputAction: TextInputAction.newline,
          decoration: InputDecoration(
            labelText: l.account_delete_reason_label,
            hintText: l.account_delete_reason_hint,
          ),
        ),
      ],
    );
  }
}

class _Pending extends StatelessWidget {
  const _Pending({required this.request});

  final AccountDeletionRequest request;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    return Card(
      color: AtolColors.warningTint,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Row(
              children: [
                ExcludeSemantics(
                  child: Icon(
                    Icons.hourglass_top,
                    color: AtolColors.warningText,
                    size: 32,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Text(l.account_delete_status_title, style: t.titleLarge),
            const SizedBox(height: 8),
            Text(l.account_delete_status_body, style: t.bodyLarge),
            const SizedBox(height: 8),
            Text(
              l.account_delete_status_since(
                AtolDates.date(request.requestedAt),
              ),
              style: t.bodyMedium,
            ),
          ],
        ),
      ),
    );
  }
}

class _OfflineNote extends StatelessWidget {
  const _OfflineNote();

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    return Semantics(
      liveRegion: true,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Icon(Icons.cloud_off, color: AtolColors.warningText),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(l.account_delete_offline_title, style: t.titleMedium),
                Text(l.account_delete_offline_body, style: t.bodyMedium),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Red [BigButton] (destructive action).
class _DangerButton extends StatelessWidget {
  const _DangerButton({
    required this.label,
    required this.onPressed,
    required this.loading,
  });

  final String label;
  final VoidCallback? onPressed;
  final bool loading;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final base = theme.filledButtonTheme.style ?? const ButtonStyle();
    return Theme(
      data: theme.copyWith(
        filledButtonTheme: FilledButtonThemeData(
          style: base.copyWith(
            backgroundColor: WidgetStateProperty.resolveWith(
              (states) => states.contains(WidgetState.disabled)
                  ? AtolColors.danger.withValues(alpha: 0.4)
                  : AtolColors.danger,
            ),
            foregroundColor: const WidgetStatePropertyAll(Colors.white),
          ),
        ),
      ),
      child: BigButton(
        label: label,
        icon: Icons.delete_forever,
        loading: loading,
        onPressed: onPressed,
      ),
    );
  }
}
