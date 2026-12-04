import 'dart:async';

import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/features/auth/application/biometric_controller.dart';
import 'package:atol_mobile/features/auth/application/session_controller.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Covers the app with the lock screen while the Management app is locked
/// and locks it again after 5 minutes in the background. It does nothing in
/// the other flavors or when the person has not switched the unlock on.
class BiometricGate extends ConsumerStatefulWidget {
  const BiometricGate({required this.child, super.key});

  final Widget child;

  @override
  ConsumerState<BiometricGate> createState() => _BiometricGateState();
}

class _BiometricGateState extends ConsumerState<BiometricGate>
    with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState s) {
    final c = ref.read(biometricControllerProvider.notifier);
    if (s == AppLifecycleState.paused) {
      c.onPaused();
    } else if (s == AppLifecycleState.resumed) {
      unawaited(c.onResumed());
    }
  }

  @override
  Widget build(BuildContext context) {
    ref.listen<Session>(sessionControllerProvider, (prev, next) {
      final c = ref.read(biometricControllerProvider.notifier);
      // Only a restored session (app start) is locked; a fresh password
      // login is not asked again.
      if (prev?.status == SessionStatus.unknown &&
          next.status == SessionStatus.authenticated) {
        unawaited(c.startup());
      } else if (next.status == SessionStatus.unauthenticated) {
        c.reset();
      }
    });
    final locked = ref.watch(
      biometricControllerProvider.select((s) => s.locked),
    );
    return Stack(
      children: [
        widget.child,
        if (locked) const Positioned.fill(child: BiometricLockScreen()),
      ],
    );
  }
}

/// Unlock screen: one job, one big button. The phone prompt opens by itself
/// and again on tap; the third failure moves to the password.
class BiometricLockScreen extends ConsumerStatefulWidget {
  const BiometricLockScreen({super.key});

  @override
  ConsumerState<BiometricLockScreen> createState() =>
      _BiometricLockScreenState();
}

class _BiometricLockScreenState extends ConsumerState<BiometricLockScreen> {
  bool _started = false;

  Future<void> _unlock() => ref
      .read(biometricControllerProvider.notifier)
      .unlock(AppLocalizations.of(context).bio_prompt_reason);

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_started) {
      _started = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) unawaited(_unlock());
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final s = ref.watch(biometricControllerProvider);
    final t = Theme.of(context).textTheme;
    return Material(
      color: Colors.white,
      child: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: ListView(
              shrinkWrap: true,
              padding: const EdgeInsets.all(24),
              children: [
                Semantics(
                  image: true,
                  label: 'ATOL',
                  child: Image.asset(
                    'assets/brand/atol-logo.png',
                    height: 96,
                    errorBuilder: (_, _, _) => const SizedBox(height: 96),
                  ),
                ),
                const SizedBox(height: 24),
                const ExcludeSemantics(
                  child: Icon(Icons.fingerprint, size: 72),
                ),
                const SizedBox(height: 16),
                Text(
                  l.bio_lock_title,
                  style: t.headlineSmall,
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 8),
                Text(
                  l.bio_lock_body,
                  style: t.bodyLarge,
                  textAlign: TextAlign.center,
                ),
                if (s.failures > 0) ...[
                  const SizedBox(height: 12),
                  Semantics(
                    liveRegion: true,
                    child: Text(
                      l.bio_tries_left(maxBiometricFailures - s.failures),
                      style: t.bodyMedium?.copyWith(
                        color: Theme.of(context).colorScheme.error,
                      ),
                      textAlign: TextAlign.center,
                    ),
                  ),
                ],
                const SizedBox(height: 24),
                BigButton(
                  label: l.bio_unlock,
                  icon: Icons.fingerprint,
                  loading: s.checking,
                  onPressed: _unlock,
                ),
                const SizedBox(height: 12),
                BigButton(
                  label: l.bio_use_password,
                  icon: Icons.password,
                  outlined: true,
                  onPressed: s.checking
                      ? null
                      : () => ref
                            .read(biometricControllerProvider.notifier)
                            .usePassword(),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Settings switch "Unlock with fingerprint or face" (Management app only).
class BiometricToggleTile extends ConsumerStatefulWidget {
  const BiometricToggleTile({super.key});

  @override
  ConsumerState<BiometricToggleTile> createState() =>
      _BiometricToggleTileState();
}

class _BiometricToggleTileState extends ConsumerState<BiometricToggleTile> {
  bool _busy = false;
  String? _message;

  @override
  void initState() {
    super.initState();
    unawaited(ref.read(biometricControllerProvider.notifier).refreshEnabled());
  }

  Future<void> _toggle(bool on) async {
    if (_busy) return;
    final l = AppLocalizations.of(context);
    final c = ref.read(biometricControllerProvider.notifier);
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      if (on) {
        final ok = await c.enable(l.bio_prompt_reason);
        if (!ok && mounted) setState(() => _message = l.bio_enable_failed);
      } else {
        await c.disable();
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l = AppLocalizations.of(context);
    final enabled = ref.watch(
      biometricControllerProvider.select((s) => s.enabled),
    );
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SwitchListTile(
          key: const Key('biometricSwitch'),
          contentPadding: EdgeInsets.zero,
          secondary: const Icon(Icons.fingerprint, size: 28),
          title: Text(l.bio_setting_title),
          subtitle: Text(l.bio_setting_body),
          value: enabled,
          onChanged: _busy ? null : _toggle,
        ),
        if (_message != null)
          Semantics(
            liveRegion: true,
            child: Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Text(
                _message!,
                style: TextStyle(color: Theme.of(context).colorScheme.error),
              ),
            ),
          ),
      ],
    );
  }
}
