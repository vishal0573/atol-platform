import 'dart:async';

import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/features/auth/application/session_controller.dart';
import 'package:atol_mobile/features/auth/domain/auth_repository.dart';
import 'package:atol_mobile/features/auth/domain/password_policy.dart';
import 'package:atol_mobile/features/auth/presentation/auth_scaffold.dart';
import 'package:atol_mobile/features/auth/presentation/forgot_password_screen.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:pinput/pinput.dart';

/// Staff step 2: the 6-digit OTP from the SMS and the new password. A
/// success ends every session, so the person signs in again.
class ResetPasswordScreen extends ConsumerStatefulWidget {
  const ResetPasswordScreen({required this.args, super.key});

  final ResetArgs args;

  @override
  ConsumerState<ResetPasswordScreen> createState() =>
      _ResetPasswordScreenState();
}

class _ResetPasswordScreenState extends ConsumerState<ResetPasswordScreen> {
  static const length = 6;
  final _formKey = GlobalKey<FormState>();
  final _pin = TextEditingController();
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  late OtpChallenge _challenge = widget.args.challenge;
  Timer? _timer;
  late int _secondsLeft = _challenge.resendAfterSec;
  bool _loading = false;
  bool _resending = false;
  bool _obscure = true;
  String? _error;
  String? _otpError;

  @override
  void initState() {
    super.initState();
    _startTimer();
  }

  @override
  void dispose() {
    _timer?.cancel();
    _pin.dispose();
    _password.dispose();
    _confirm.dispose();
    super.dispose();
  }

  void _startTimer() {
    _timer?.cancel();
    _secondsLeft = _challenge.resendAfterSec;
    _timer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (_secondsLeft <= 1) t.cancel();
      if (mounted) setState(() => _secondsLeft = _secondsLeft - 1);
    });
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
    final l = AppLocalizations.of(context);
    setState(() {
      _error = null;
      _otpError = null;
    });
    final otpOk = _pin.text.length == length;
    if (!otpOk) setState(() => _otpError = l.auth_otp_incomplete);
    if (!_formKey.currentState!.validate() || !otpOk) return;
    setState(() => _loading = true);
    try {
      await ref
          .read(passwordResetRepositoryProvider)
          .reset(
            identifier: widget.args.identifier,
            code: _pin.text,
            newPassword: _password.text,
          );
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(l.fp_done)));
      context.go(Routes.login);
    } on Failure catch (f) {
      if (!mounted) return;
      final msg = failureMessage(l, f);
      setState(() {
        if (f.code == 'OTP_INVALID' || f.code == 'OTP_EXPIRED') {
          _otpError = msg;
          _pin.clear();
        } else {
          _error = msg;
        }
      });
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _resend() async {
    if (_resending || _secondsLeft > 0) return;
    final l = AppLocalizations.of(context);
    setState(() {
      _resending = true;
      _error = null;
    });
    try {
      final c = await ref
          .read(passwordResetRepositoryProvider)
          .requestCode(widget.args.identifier);
      if (!mounted) return;
      _challenge = c;
      _pin.clear();
      _startTimer();
    } on Failure catch (f) {
      if (mounted) setState(() => _error = failureMessage(l, f));
    } finally {
      if (mounted) setState(() => _resending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final theme = Theme.of(context);
    final base = PinTheme(
      width: 48,
      height: 56,
      textStyle: theme.textTheme.titleLarge,
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: theme.colorScheme.outline, width: 1.2),
      ),
    );
    final canResend = _secondsLeft <= 0;
    return AuthScaffold(
      title: l.fp_reset_title,
      showBack: true,
      children: [
        Text(
          l.fp_reset_title,
          style: theme.textTheme.headlineSmall,
          textAlign: TextAlign.center,
        ),
        const SizedBox(height: 8),
        Text(
          l.fp_otp_sent,
          style: theme.textTheme.bodyLarge,
          textAlign: TextAlign.center,
        ),
        const SizedBox(height: 24),
        Material(
          type: MaterialType.transparency,
          child: Center(
            child: Pinput(
              key: const Key('resetOtpField'),
              length: length,
              controller: _pin,
              defaultPinTheme: base,
              focusedPinTheme: base.copyWith(
                decoration: base.decoration!.copyWith(
                  border: Border.all(
                    color: theme.colorScheme.primary,
                    width: 2,
                  ),
                ),
              ),
              errorPinTheme: base.copyWith(
                decoration: base.decoration!.copyWith(
                  border: Border.all(color: theme.colorScheme.error, width: 2),
                ),
              ),
              forceErrorState: _otpError != null,
              onChanged: (v) {
                if (_otpError != null && v.isNotEmpty) {
                  setState(() => _otpError = null);
                }
              },
            ),
          ),
        ),
        if (_otpError != null) ...[
          const SizedBox(height: 8),
          Semantics(
            liveRegion: true,
            child: Text(
              _otpError!,
              textAlign: TextAlign.center,
              style: TextStyle(color: theme.colorScheme.error),
            ),
          ),
        ],
        const SizedBox(height: 16),
        Form(
          key: _formKey,
          child: Column(
            children: [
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
                  suffixIcon: IconButton(
                    tooltip: _obscure
                        ? l.auth_password_show
                        : l.auth_password_hide,
                    icon: Icon(
                      _obscure ? Icons.visibility : Icons.visibility_off,
                    ),
                    onPressed: () => setState(() => _obscure = !_obscure),
                  ),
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
                  suffixIcon: IconButton(
                    tooltip: _obscure
                        ? l.auth_password_show
                        : l.auth_password_hide,
                    icon: Icon(
                      _obscure ? Icons.visibility : Icons.visibility_off,
                    ),
                    onPressed: () => setState(() => _obscure = !_obscure),
                  ),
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
          label: l.fp_save,
          icon: Icons.check,
          loading: _loading,
          onPressed: _submit,
        ),
        const SizedBox(height: 12),
        BigButton(
          outlined: true,
          icon: Icons.refresh,
          label: canResend
              ? l.auth_otp_resend
              : l.auth_otp_resend_in(_secondsLeft),
          loading: _resending,
          onPressed: canResend ? _resend : null,
        ),
      ],
    );
  }
}
