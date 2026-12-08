import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/theme/colors.dart';
import 'package:atol_mobile/core/widgets/atol_app_bar.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/info_row.dart';
import 'package:atol_mobile/core/widgets/offline_banner.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/features/requirements/presentation/requirement_widgets.dart';
import 'package:atol_mobile/features/users/data/users_providers.dart';
import 'package:atol_mobile/features/users/domain/user_models.dart';
import 'package:atol_mobile/features/users/presentation/users_screen.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

const minDeactivateReason = 5;

/// One user: activate or deactivate, log out a lost device, reset access
/// (staff) or reset the device (partner). Every action asks first and the
/// server records it in the audit log.
class UserDetailScreen extends ConsumerStatefulWidget {
  const UserDetailScreen({required this.user, super.key});

  final ManagedUser user;

  @override
  ConsumerState<UserDetailScreen> createState() => _UserDetailScreenState();
}

class _UserDetailScreenState extends ConsumerState<UserDetailScreen> {
  late bool _active = widget.user.active;
  bool _busy = false;
  String? _error;

  Future<void> _run(Future<void> Function() call, String done) async {
    if (_busy) return;
    final l = AppLocalizations.of(context);
    setState(() {
      _busy = true;
      _error = null;
    });
    final messenger = ScaffoldMessenger.of(context);
    try {
      await call();
      messenger.showSnackBar(SnackBar(content: Text(done)));
      ref
        ..invalidate(userDevicesProvider(widget.user.id))
        ..invalidate(userSearchProvider);
    } on Failure catch (f) {
      if (mounted) {
        setState(() {
          _error = f is NetworkFailure
              ? l.usr_needs_connection
              : f.params['reason'] == 'LAST_ADMIN'
              ? l.usr_last_admin
              : f.params['reason'] == 'LAST_APPROVER'
              ? l.usr_last_approver
              : failureMessage(l, f);
        });
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<bool> _confirm(String title, String body, String yes) async {
    final l = AppLocalizations.of(context);
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(title),
        content: Text(body),
        actions: [
          TextButton(
            style: TextButton.styleFrom(minimumSize: const Size(64, 48)),
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(l.common_cancel),
          ),
          FilledButton(
            style: FilledButton.styleFrom(minimumSize: const Size(64, 48)),
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(yes),
          ),
        ],
      ),
    );
    return ok == true && mounted;
  }

  Future<void> _deactivate() async {
    final l = AppLocalizations.of(context);
    final reason = await showDialog<String>(
      context: context,
      builder: (_) => const _ReasonDialog(),
    );
    if (reason == null || !mounted) return;
    await _run(() async {
      await ref
          .read(usersRepositoryProvider)
          .deactivate(widget.user.id, reason);
      if (mounted) setState(() => _active = false);
    }, l.usr_deactivated);
  }

  Future<void> _activate() async {
    final l = AppLocalizations.of(context);
    if (!await _confirm(
      l.usr_activate_title,
      l.usr_activate_body(widget.user.name),
      l.usr_activate,
    )) {
      return;
    }
    await _run(() async {
      await ref.read(usersRepositoryProvider).activate(widget.user.id);
      if (mounted) setState(() => _active = true);
    }, l.usr_activated);
  }

  Future<void> _logoutEverywhere() async {
    final l = AppLocalizations.of(context);
    final partner = widget.user.isPartner;
    if (!await _confirm(
      partner ? l.usr_reset_device_title : l.usr_reset_access_title,
      partner
          ? l.usr_reset_device_body(widget.user.name)
          : l.usr_reset_access_body(widget.user.name),
      partner ? l.usr_reset_device : l.usr_reset_access,
    )) {
      return;
    }
    await _run(
      () => ref.read(usersRepositoryProvider).logoutEverywhere(widget.user.id),
      partner ? l.usr_device_reset_done : l.usr_access_reset_done,
    );
  }

  /// Staff only: set a temporary password and show it once.
  Future<void> _resetPassword() async {
    final l = AppLocalizations.of(context);
    if (!await _confirm(
      l.usr_reset_confirm_title,
      l.usr_reset_confirm_body(widget.user.name),
      l.usr_reset_password,
    )) {
      return;
    }
    if (_busy) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    String? temp;
    try {
      temp = await ref
          .read(usersRepositoryProvider)
          .resetPassword(widget.user.id);
      ref.invalidate(userDevicesProvider(widget.user.id));
    } on Failure catch (f) {
      if (mounted) {
        setState(
          () => _error = f is NetworkFailure
              ? l.usr_needs_connection
              : failureMessage(l, f),
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
    if (temp == null || temp.isEmpty || !mounted) return;
    await showDialog<void>(
      context: context,
      barrierDismissible: false,
      builder: (_) =>
          _TempPasswordDialog(name: widget.user.name, password: temp!),
    );
  }

  Future<void> _logoutDevice(UserDevice d) async {
    final l = AppLocalizations.of(context);
    if (!await _confirm(
      l.usr_logout_device_title,
      l.usr_logout_device_body(d.name ?? d.platform),
      l.usr_logout_device,
    )) {
      return;
    }
    await _run(
      () =>
          ref.read(usersRepositoryProvider).logoutDevice(widget.user.id, d.id),
      l.usr_device_logged_out,
    );
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    final u = widget.user;
    final devices = ref.watch(userDevicesProvider(u.id));
    return Scaffold(
      appBar: AtolAppBar(title: l.usr_detail_title),
      body: Column(
        children: [
          const OfflineBanner(),
          Expanded(
            child: ListView(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
              children: [
                Text(u.name, style: t.headlineSmall),
                const SizedBox(height: 8),
                Align(
                  alignment: Alignment.centerLeft,
                  child: UserStatusChip(active: _active),
                ),
                const SizedBox(height: 8),
                InfoRow(
                  icon: u.isPartner ? Icons.local_shipping : Icons.badge,
                  label: l.usr_kind_label,
                  value: u.isPartner
                      ? l.usr_partner
                      : (u.roles.isEmpty ? l.usr_staff : u.roles.join(', ')),
                ),
                if (u.mobile != null)
                  InfoRow(
                    icon: Icons.phone_outlined,
                    label: l.usr_mobile_label,
                    value: u.mobile!,
                  ),
                if (u.email != null)
                  InfoRow(
                    icon: Icons.mail_outline,
                    label: l.usr_email_label,
                    value: u.email!,
                  ),
                if (_error != null) ...[
                  const SizedBox(height: 12),
                  Semantics(
                    liveRegion: true,
                    child: Container(
                      padding: const EdgeInsets.all(12),
                      decoration: BoxDecoration(
                        color: AtolColors.dangerTint,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: AtolColors.danger),
                      ),
                      child: Row(
                        children: [
                          const Icon(
                            Icons.error_outline,
                            color: AtolColors.danger,
                          ),
                          const SizedBox(width: 8),
                          Expanded(child: Text(_error!)),
                        ],
                      ),
                    ),
                  ),
                ],
                const SizedBox(height: 16),
                if (_active)
                  BigButton(
                    label: l.usr_deactivate,
                    icon: Icons.person_off_outlined,
                    outlined: true,
                    loading: _busy,
                    onPressed: _deactivate,
                  )
                else
                  BigButton(
                    label: l.usr_activate,
                    icon: Icons.person_add_alt_1,
                    loading: _busy,
                    onPressed: _activate,
                  ),
                const SizedBox(height: 12),
                BigButton(
                  label: u.isPartner ? l.usr_reset_device : l.usr_reset_access,
                  icon: u.isPartner ? Icons.phonelink_erase : Icons.key_off,
                  outlined: true,
                  onPressed: _busy ? null : _logoutEverywhere,
                ),
                if (!u.isPartner && _active) ...[
                  const SizedBox(height: 12),
                  BigButton(
                    label: l.usr_reset_password,
                    icon: Icons.password,
                    outlined: true,
                    onPressed: _busy ? null : _resetPassword,
                  ),
                ],
                const SizedBox(height: 24),
                Text(l.usr_devices_title, style: t.titleLarge),
                const SizedBox(height: 8),
                devices.when(
                  loading: () => const Padding(
                    padding: EdgeInsets.all(16),
                    child: Center(child: CircularProgressIndicator()),
                  ),
                  error: (e, _) => SizedBox(
                    height: 240,
                    child: ErrorView(
                      failure: failureFrom(e),
                      onRetry: () => ref.invalidate(userDevicesProvider(u.id)),
                    ),
                  ),
                  data: (list) => list.isEmpty
                      ? Padding(
                          padding: const EdgeInsets.symmetric(vertical: 16),
                          child: Text(l.usr_no_devices),
                        )
                      : Column(
                          children: [
                            for (final d in list)
                              _DeviceCard(
                                device: d,
                                busy: _busy,
                                onLogout: () => _logoutDevice(d),
                              ),
                          ],
                        ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _DeviceCard extends StatelessWidget {
  const _DeviceCard({
    required this.device,
    required this.busy,
    required this.onLogout,
  });

  final UserDevice device;
  final bool busy;
  final VoidCallback onLogout;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Icon(Icons.smartphone),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    device.name ?? device.platform,
                    style: t.titleMedium,
                  ),
                ),
              ],
            ),
            if (device.lastSeenAt != null)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(
                  l.usr_last_seen(dateTimeText(context, device.lastSeenAt!)),
                  style: t.bodyMedium?.copyWith(
                    color: AtolColors.textSecondary,
                  ),
                ),
              ),
            const SizedBox(height: 12),
            BigButton(
              label: l.usr_logout_device,
              icon: Icons.logout,
              outlined: true,
              onPressed: busy ? null : onLogout,
            ),
          ],
        ),
      ),
    );
  }
}

class _ReasonDialog extends StatefulWidget {
  const _ReasonDialog();

  @override
  State<_ReasonDialog> createState() => _ReasonDialogState();
}

class _ReasonDialogState extends State<_ReasonDialog> {
  final _reason = TextEditingController();
  String? _error;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return AlertDialog(
      icon: const Icon(Icons.person_off_outlined, color: AtolColors.danger),
      title: Text(l.usr_deactivate_title),
      content: TextField(
        key: const Key('deactivateReason'),
        controller: _reason,
        maxLength: 300,
        maxLines: 3,
        autofocus: true,
        decoration: InputDecoration(
          labelText: l.usr_reason_label,
          errorText: _error,
        ),
      ),
      actions: [
        TextButton(
          style: TextButton.styleFrom(minimumSize: const Size(64, 48)),
          onPressed: () => Navigator.pop(context),
          child: Text(l.common_cancel),
        ),
        FilledButton(
          style: FilledButton.styleFrom(
            minimumSize: const Size(64, 48),
            backgroundColor: AtolColors.danger,
          ),
          onPressed: () {
            final text = _reason.text.trim();
            if (text.length < minDeactivateReason) {
              setState(() => _error = l.usr_reason_required);
              return;
            }
            Navigator.pop(context, text);
          },
          child: Text(l.usr_deactivate),
        ),
      ],
    );
  }
}

/// The temporary password, shown once. Nothing here is saved or logged.
class _TempPasswordDialog extends StatelessWidget {
  const _TempPasswordDialog({required this.name, required this.password});

  final String name;
  final String password;

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final t = Theme.of(context).textTheme;
    return AlertDialog(
      icon: const Icon(Icons.password, color: AtolColors.blue),
      title: Text(l.usr_reset_done_title),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(l.usr_reset_done_body(name)),
          const SizedBox(height: 16),
          SelectableText(
            password,
            key: const Key('tempPassword'),
            style: t.headlineSmall?.copyWith(letterSpacing: 2),
          ),
        ],
      ),
      actions: [
        TextButton.icon(
          style: TextButton.styleFrom(minimumSize: const Size(64, 48)),
          icon: const Icon(Icons.copy),
          onPressed: () async {
            final messenger = ScaffoldMessenger.of(context);
            await Clipboard.setData(ClipboardData(text: password));
            messenger.showSnackBar(SnackBar(content: Text(l.usr_reset_copied)));
          },
          label: Text(l.usr_reset_copy),
        ),
        FilledButton(
          style: FilledButton.styleFrom(minimumSize: const Size(64, 48)),
          onPressed: () => Navigator.pop(context),
          child: Text(l.usr_reset_done),
        ),
      ],
    );
  }
}
