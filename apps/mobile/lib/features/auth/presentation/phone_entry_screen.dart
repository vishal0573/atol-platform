import 'package:atol_mobile/core/errors/error_mapper.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/features/auth/application/session_controller.dart';
import 'package:atol_mobile/features/auth/domain/validators.dart';
import 'package:atol_mobile/features/auth/presentation/auth_scaffold.dart';
import 'package:atol_mobile/features/auth/presentation/otp_screen.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

/// Partner step 1: mobile number (10-digit Indian validation).
class PhoneEntryScreen extends ConsumerStatefulWidget {
  const PhoneEntryScreen({super.key});

  @override
  ConsumerState<PhoneEntryScreen> createState() => _PhoneEntryScreenState();
}

class _PhoneEntryScreenState extends ConsumerState<PhoneEntryScreen> {
  final _formKey = GlobalKey<FormState>();
  final _controller = TextEditingController();
  bool _loading = false;
  String? _serverError;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_loading) return;
    setState(() => _serverError = null);
    if (!_formKey.currentState!.validate()) return;
    final l = AppLocalizations.of(context);
    setState(() => _loading = true);
    final mobile = _controller.text.trim();
    try {
      final challenge = await ref
          .read(authRepositoryProvider)
          .requestOtp(mobile);
      if (!mounted) return;
      await context.push(
        '/otp',
        extra: OtpArgs(mobile: mobile, challenge: challenge),
      );
    } on Failure catch (f) {
      if (!mounted) return;
      final field = f is ValidationFailure ? f.forField('mobile') : null;
      setState(
        () => _serverError = field == null
            ? failureMessage(l, f)
            : fieldErrorMessage(l, field),
      );
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    return AuthScaffold(
      title: l.auth_partner_title,
      children: [
        const SizedBox(height: 8),
        Text(
          l.auth_partner_subtitle,
          style: Theme.of(context).textTheme.bodyLarge,
          textAlign: TextAlign.center,
        ),
        const SizedBox(height: 24),
        Form(
          key: _formKey,
          child: TextFormField(
            key: const Key('mobileField'),
            controller: _controller,
            keyboardType: TextInputType.phone,
            textInputAction: TextInputAction.done,
            autofillHints: const [AutofillHints.telephoneNumberNational],
            inputFormatters: [
              FilteringTextInputFormatter.digitsOnly,
              LengthLimitingTextInputFormatter(10),
            ],
            style: Theme.of(context).textTheme.titleLarge,
            decoration: InputDecoration(
              labelText: l.auth_mobile_label,
              prefixText: '+91  ',
              prefixIcon: const Icon(Icons.phone_android),
            ),
            validator: (v) {
              final value = (v ?? '').trim();
              if (value.isEmpty) return l.auth_mobile_required;
              if (!isValidIndianMobile(value)) return l.auth_mobile_invalid;
              return null;
            },
            onFieldSubmitted: (_) => _submit(),
          ),
        ),
        if (_serverError != null) ...[
          const SizedBox(height: 12),
          Semantics(
            liveRegion: true,
            child: Text(
              _serverError!,
              style: TextStyle(color: Theme.of(context).colorScheme.error),
            ),
          ),
        ],
        const SizedBox(height: 24),
        BigButton(
          label: l.auth_send_otp,
          icon: Icons.sms_outlined,
          loading: _loading,
          onPressed: _submit,
        ),
      ],
    );
  }
}
