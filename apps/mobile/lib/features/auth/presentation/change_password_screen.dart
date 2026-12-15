import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/features/auth/application/session_controller.dart';
import 'package:atol_mobile/features/auth/domain/password_policy.dart';
import 'package:atol_mobile/features/auth/presentation/auth_scaffold.dart';
import 'package:atol_mobile/features/auth/presentation/confirm_logout.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Shown right after sign-in with an administrator's temporary password. The
/// router allows no other screen until the password is replaced; the only
/// way out is signing out. Same password rule as the reset screen.
class ChangePasswordScreen extends ConsumerStatefulWidget {
  const ChangePasswordScreen({super.key});

  @override
  ConsumerState<ChangePasswordScreen> createState() =>
      _ChangePasswordScreenState();
}

class _ChangePasswordScreenState extends ConsumerState<ChangePasswordScreen> {
  final _formKey = GlobalKey<FormState>();
  final _current = TextEditingController();
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  bool _loading = false;
  bool _obscure = true;
  String? _error;

  @override
  void dispose() {
    _current.dispose();
    _password.dispose();
    _confirm.dispose();
    super.dispose();
  }

  String? _passwordError(AppLocalizations l, String? v) =>
      switch (checkPassword(v ?? '')) {
        null => null,
        PasswordProblem.tooShort => l.fp_password_short,
        PasswordProblem.tooLong => l.fp_password_long,
        PasswordProblem.missingKinds => l.fp_password_kinds,
      };

  Future<void> _submit() async {
    if (_loading) return;
    setState(() => _error = null);
    if (!_formKey.currentState!.validate()) return;
    final l = AppLocalizations.of(context);
    setState(() => _loading = true);
    try {
      await ref
          .read(passwordResetRepositoryProvider)
          .change(currentPassword: _current.text, newPassword: _password.text);
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(l.cp_done)));
      ref.read(sessionControllerProvider.notifier).passwordChanged();
    } on Failure catch (f) {
      if (mounted) setState(() => _error = failureMessage(l, f));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final toggle = IconButton(
      tooltip: _obscure ? l.auth_password_show : l.auth_password_hide,
      icon: Icon(_obscure ? Icons.visibility : Icons.visibility_off),
      onPressed: () => setState(() => _obscure = !_obscure),
    );
    return PopScope(
      canPop: false,
      child: AuthScaffold(
        title: l.cp_title,
        children: [
          const SizedBox(height: 8),
          Text(
            l.cp_body,
            style: theme.textTheme.bodyLarge,
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 24),
          Form(
            key: _formKey,
            child: Column(
              children: [
                TextFormField(
                  key: const Key('currentPasswordField'),
                  controller: _current,
                  obscureText: _obscure,
                  textInputAction: TextInputAction.next,
                  autofillHints: const [AutofillHints.password],
                  decoration: InputDecoration(
                    labelText: l.cp_current,
                    prefixIcon: const Icon(Icons.lock_outline),
                    suffixIcon: toggle,
                  ),
                  validator: (v) =>
                      (v ?? '').isEmpty ? l.cp_current_required : null,
                ),
                const SizedBox(height: 16),
                TextFormField(
                  key: const Key('newPasswordField'),
                  controller: _password,
                  obscureText: _obscure,
                  textInputAction: TextInputAction.next,
                  autofillHints: const [AutofillHints.newPassword],
                  decoration: InputDecoration(
                    labelText: l.fp_new_password,
                    helperText: l.fp_password_rule,
                    helperMaxLines: 3,
                    prefixIcon: const Icon(Icons.lock_outline),
                    suffixIcon: toggle,
                  ),
                  validator: (v) => _passwordError(l, v),
                ),
                const SizedBox(height: 16),
                TextFormField(
                  key: const Key('confirmPasswordField'),
                  controller: _confirm,
                  obscureText: _obscure,
                  textInputAction: TextInputAction.done,
                  decoration: InputDecoration(
                    labelText: l.fp_confirm_password,
                    prefixIcon: const Icon(Icons.lock_outline),
                    suffixIcon: toggle,
                  ),
                  validator: (v) =>
                      v == _password.text ? null : l.fp_password_mismatch,
                  onFieldSubmitted: (_) => _submit(),
                ),
              ],
            ),
          ),
          if (_error != null) ...[
            const SizedBox(height: 12),
            Semantics(
              liveRegion: true,
              child: Text(
                _error!,
                style: TextStyle(color: theme.colorScheme.error),
              ),
            ),
          ],
          const SizedBox(height: 24),
          BigButton(
            label: l.cp_save,
            icon: Icons.check,
            loading: _loading,
            onPressed: _submit,
          ),
          const SizedBox(height: 12),
          BigButton(
            outlined: true,
            icon: Icons.logout,
            label: l.cp_sign_out,
            onPressed: _loading ? null : () => confirmAndLogout(context, ref),
          ),
        ],
      ),
    );
  }
}
