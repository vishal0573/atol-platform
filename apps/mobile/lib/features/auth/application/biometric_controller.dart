import 'dart:async';

import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/features/auth/application/session_controller.dart';
import 'package:atol_mobile/features/auth/data/biometric_store.dart';
import 'package:atol_mobile/features/auth/data/local_auth_authenticator.dart';
import 'package:atol_mobile/features/auth/domain/biometric_authenticator.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Wrong biometric tries before the password is asked (US-M21-16 #2).
const maxBiometricFailures = 3;

/// Background time after which the app locks again (architecture doc 11).
const biometricLockAfter = Duration(minutes: 5);

final biometricAuthenticatorProvider = Provider<BiometricAuthenticator>(
  (ref) => LocalAuthAuthenticator(),
);

/// Wall clock, replaceable in tests.
final biometricClockProvider = Provider<DateTime Function()>(
  (ref) => DateTime.now,
);

final biometricStoreProvider = Provider<BiometricStore>(
  (ref) => SecureBiometricStore(),
);

@immutable
class BiometricState {
  const BiometricState({
    this.enabled = false,
    this.locked = false,
    this.failures = 0,
    this.checking = false,
  });

  /// The person chose "unlock with fingerprint or face" on this phone.
  final bool enabled;

  /// The app is covered by the lock screen.
  final bool locked;
  final int failures;

  /// A phone prompt is open.
  final bool checking;

  BiometricState copyWith({
    bool? enabled,
    bool? locked,
    int? failures,
    bool? checking,
  }) => BiometricState(
    enabled: enabled ?? this.enabled,
    locked: locked ?? this.locked,
    failures: failures ?? this.failures,
    checking: checking ?? this.checking,
  );
}

/// Biometric unlock of the Management app (US-M21-16):
/// 1. enabled: open the app (or come back after 5 minutes) and unlock with
///    fingerprint or face instead of typing the password;
/// 2. three failed tries: the password is required (the session ends);
/// 3. the phone's biometric set changed: the password is required once and
///    the choice is switched off until it is made again.
/// The refresh token stays in Keychain / Keystore all along.
class BiometricController extends Notifier<BiometricState> {
  DateTime? _pausedAt;

  BiometricAuthenticator get _auth => ref.read(biometricAuthenticatorProvider);
  BiometricStore get _store => ref.read(biometricStoreProvider);

  bool get _supported =>
      ref.read(flavorConfigProvider).flavor == Flavor.management;

  @override
  BiometricState build() => const BiometricState();

  /// App start with a saved session: lock when enabled, unless the biometric
  /// set changed meanwhile.
  Future<void> startup() async {
    if (!_supported || !await _store.readEnabled()) return;
    if (await _changed()) {
      await _forcePassword(SessionNotice.biometricChanged);
      return;
    }
    state = state.copyWith(enabled: true, locked: true, failures: 0);
  }

  Future<bool> _changed() async =>
      await _auth.signature() != (await _store.readSignature() ?? '');

  /// Back to the app: lock when it was away for [biometricLockAfter].
  void onPaused() => _pausedAt = ref.read(biometricClockProvider)();

  Future<void> onResumed() async {
    final since = _pausedAt;
    _pausedAt = null;
    if (!state.enabled || state.locked || since == null) return;
    if (ref.read(biometricClockProvider)().difference(since) <
        biometricLockAfter) {
      return;
    }
    if (await _changed()) {
      await _forcePassword(SessionNotice.biometricChanged);
      return;
    }
    state = state.copyWith(locked: true, failures: 0);
  }

  /// Asks the phone. Success unlocks; each failure counts and the third one
  /// ends the session so the password is needed.
  Future<void> unlock(String reason) async {
    if (!state.locked || state.checking) return;
    state = state.copyWith(checking: true);
    final ok = await _auth.authenticate(reason);
    if (ok) {
      state = state.copyWith(locked: false, failures: 0, checking: false);
      return;
    }
    final failures = state.failures + 1;
    if (failures >= maxBiometricFailures) {
      await _forcePassword(SessionNotice.biometricFailed);
      return;
    }
    state = state.copyWith(failures: failures, checking: false);
  }

  /// "Use password instead".
  Future<void> usePassword() => _forcePassword(SessionNotice.none);

  /// Turns the unlock on after the phone confirmed the person. False when
  /// the phone has no biometrics or the check failed.
  Future<bool> enable(String reason) async {
    if (!_supported || !await _auth.isAvailable()) return false;
    if (!await _auth.authenticate(reason)) return false;
    await _store.save(enabled: true, signature: await _auth.signature());
    state = state.copyWith(enabled: true);
    return true;
  }

  Future<void> disable() async {
    await _store.save(enabled: false);
    state = const BiometricState();
  }

  /// Loads the saved choice for the settings switch.
  Future<void> refreshEnabled() async {
    if (!_supported) return;
    // A storage that cannot be read (broken keystore) counts as "off".
    final on = await _store.readEnabled().catchError((Object _) => false);
    if (on != state.enabled) state = state.copyWith(enabled: on);
  }

  /// Signed out (any reason): drop the lock, keep the saved choice.
  void reset() => state = BiometricState(enabled: state.enabled);

  Future<void> _forcePassword(SessionNotice notice) async {
    // Changed biometrics invalidate the choice; failures and "use password"
    // keep it, the next password login unlocks the app again.
    if (notice == SessionNotice.biometricChanged) {
      await _store.save(enabled: false);
    }
    state = const BiometricState();
    await ref.read(sessionControllerProvider.notifier).requirePassword(notice);
  }
}

final biometricControllerProvider =
    NotifierProvider<BiometricController, BiometricState>(
      BiometricController.new,
    );
