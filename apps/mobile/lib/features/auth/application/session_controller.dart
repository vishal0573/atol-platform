import 'dart:async';

import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/features/auth/data/auth_repository_impl.dart';
import 'package:atol_mobile/features/auth/data/password_reset_repository.dart';
import 'package:atol_mobile/features/auth/domain/auth_repository.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

enum SessionStatus { unknown, unauthenticated, authenticated }

/// Why the user is back at login (shown as a banner there).
enum SessionNotice {
  none,
  expired,
  deviceRevoked,

  /// Three failed biometric tries: the password is asked.
  biometricFailed,

  /// The phone's biometric set changed: the password is asked once.
  biometricChanged,
}

@immutable
class Session {
  const Session(
    this.status, {
    this.userName,
    this.notice = SessionNotice.none,
    this.mustChangePassword = false,
  });

  final SessionStatus status;

  /// Signed in with an administrator's temporary password: the router only
  /// allows the change-password screen.
  final bool mustChangePassword;
  final String? userName;
  final SessionNotice notice;
}

final authRepositoryProvider = Provider<AuthRepository>(
  (ref) => AuthRepositoryImpl(
    dio: ref.watch(dioProvider),
    tokenStore: ref.watch(tokenStoreProvider),
    flavor: ref.watch(flavorConfigProvider).flavor,
  ),
);

final passwordResetRepositoryProvider = Provider<PasswordResetRepository>(
  (ref) => PasswordResetRepository(dio: ref.watch(dioProvider)),
);

/// Holds whether a user is signed in. The router listens to it.
class SessionController extends Notifier<Session> {
  @override
  Session build() {
    unawaited(_restore());
    return const Session(SessionStatus.unknown);
  }

  Future<void> _restore() async {
    final store = ref.read(tokenStoreProvider);
    final refresh = await store.readRefreshToken();
    state = refresh == null
        ? const Session(SessionStatus.unauthenticated)
        : Session(
            SessionStatus.authenticated,
            userName: await store.readUserName(),
          );
  }

  /// Called after a successful login (tokens already stored).
  void signedIn(AuthUser user) => state = Session(
    SessionStatus.authenticated,
    userName: user.name,
    mustChangePassword: user.mustChangePassword,
  );

  /// The API answered `PASSWORD_CHANGE_REQUIRED` (e.g. a restored session).
  void passwordChangeRequired() {
    if (state.status != SessionStatus.authenticated) return;
    if (state.mustChangePassword) return;
    state = Session(
      SessionStatus.authenticated,
      userName: state.userName,
      mustChangePassword: true,
    );
  }

  /// The new password was saved: the app opens.
  void passwordChanged() => state = Session(
    SessionStatus.authenticated,
    userName: state.userName,
  );

  /// Refresh token was rejected: back to login.
  void expire() => _signedOut(SessionNotice.expired);

  /// Another device logged this one out (ATOL-211): back to login with a
  /// clear message.
  void deviceRevoked() => _signedOut(SessionNotice.deviceRevoked);

  void _signedOut(SessionNotice notice) {
    unawaited(ref.read(appConfigCacheProvider).clearUserData());
    state = Session(SessionStatus.unauthenticated, notice: notice);
  }

  /// Biometric unlock gave up: end this session (server logout, tokens
  /// cleared) so the password screen shows. Unsent items stay on the phone
  /// and go out after the next sign-in.
  Future<void> requirePassword(SessionNotice notice) async {
    await ref.read(authRepositoryProvider).logout();
    state = Session(SessionStatus.unauthenticated, notice: notice);
  }

  Future<void> logout() async {
    await ref.read(authRepositoryProvider).logout();
    await ref.read(appConfigCacheProvider).clearUserData();
    state = const Session(SessionStatus.unauthenticated);
  }
}

final sessionControllerProvider = NotifierProvider<SessionController, Session>(
  SessionController.new,
);
