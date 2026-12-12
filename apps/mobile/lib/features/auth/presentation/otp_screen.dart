import 'dart:async';

import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/features/auth/application/session_controller.dart';
import 'package:atol_mobile/features/auth/domain/auth_repository.dart';
import 'package:atol_mobile/features/auth/presentation/auth_scaffold.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:pinput/pinput.dart';

/// Route payload for the OTP screen.
class OtpArgs {
  const OtpArgs({required this.mobile, required this.challenge});

  final String mobile;
  final OtpChallenge challenge;
}

/// Partner step 2: 6-digit OTP with resend timer.
class OtpScreen extends ConsumerStatefulWidget {
  const OtpScreen({required this.args, super.key});

  final OtpArgs args;

  @override
  ConsumerState<OtpScreen> createState() => _OtpScreenState();
}

class _OtpScreenState extends ConsumerState<OtpScreen> {
  static const length = 6;
  final _pin = TextEditingController();
  final _focus = FocusNode();
  late OtpChallenge _challenge = widget.args.challenge;
  Timer? _timer;
  late int _secondsLeft = _challenge.resendAfterSec;
  bool _loading = false;
  bool _resending = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _startTimer();
  }

  @override
  void dispose() {
    _timer?.cancel();
    _pin.dispose();
    _focus.dispose();
    super.dispose();
  }

  void _startTimer() {
    _timer?.cancel();
    _secondsLeft = _challenge.resendAfterSec;
    _timer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (_secondsLeft <= 1) {
        t.cancel();
      }
      if (mounted) setState(() => _secondsLeft = _secondsLeft - 1);
    });
  }

  Future<void> _verify() async {
    if (_loading) return;
    final l = AppLocalizations.of(context);
    if (_pin.text.length < length) {
      setState(() => _error = l.auth_otp_incomplete);
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final user = await ref
          .read(authRepositoryProvider)
          .verifyOtp(challengeId: _challenge.challengeId, code: _pin.text);
      final session = ref.read(sessionControllerProvider.notifier);
      await session.claimDevice();
      session.signedIn(user);
      // The router redirect moves to home once the session is authenticated.
    } on Failure catch (f) {
      if (!mounted) return;
      setState(() => _error = failureMessage(l, f));
      _pin.clear();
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
          .read(authRepositoryProvider)
          .requestOtp(widget.args.mobile);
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
      title: l.auth_otp_title,
      showBack: true,
      children: [
        Text(
          l.auth_otp_title,
          style: theme.textTheme.headlineSmall,
          textAlign: TextAlign.center,
        ),
        const SizedBox(height: 8),
        Text(
          l.auth_otp_sent_to(widget.args.mobile),
          style: theme.textTheme.bodyLarge,
          textAlign: TextAlign.center,
        ),
        const SizedBox(height: 24),
        // Pinput needs a Material ancestor inside the scroll view.
        Material(
          type: MaterialType.transparency,
          child: Center(
            child: Pinput(
              key: const Key('otpField'),
              length: length,
              controller: _pin,
              focusNode: _focus,
              autofocus: true,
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
              forceErrorState: _error != null,
              onChanged: (v) {
                // Typing clears the error; the programmatic clear after a
                // failed verify (empty text) must keep it visible.
                if (_error != null && v.isNotEmpty) {
                  setState(() => _error = null);
                }
              },
              onCompleted: (_) => _verify(),
            ),
          ),
        ),
        if (_error != null) ...[
          const SizedBox(height: 12),
          Semantics(
            liveRegion: true,
            child: Text(
              _error!,
              textAlign: TextAlign.center,
              style: TextStyle(
                color: theme.colorScheme.error,
                fontWeight: FontWeight.w500,
              ),
            ),
          ),
        ],
        const SizedBox(height: 24),
        BigButton(
          label: l.auth_otp_verify,
          icon: Icons.check,
          loading: _loading,
          onPressed: _verify,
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
        TextButton(
          onPressed: () => context.pop(),
          child: Text(l.auth_otp_change_number),
        ),
      ],
    );
  }
}
