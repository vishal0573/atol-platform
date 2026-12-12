import 'dart:async';
import 'dart:convert';

import 'package:atol_mobile/app/error_reporting.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/features/auth/data/auth_repository_impl.dart';
import 'package:atol_mobile/features/auth/data/password_reset_repository.dart';
import 'package:atol_mobile/features/auth/domain/auth_repository.dart';
import 'package:atol_mobile/features/enquiries/data/enquiry_draft_store.dart';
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
    final userName = refresh == null ? null : await store.readUserName();
    // A sign-in or a forced sign-out may have happened while the store was
    // read: never overwrite it (it would drop the "logged out" notice).
    if (state.status != SessionStatus.unknown) return;
    state = refresh == null
        ? const Session(SessionStatus.unauthenticated)
        : Session(SessionStatus.authenticated, userName: userName);
  }

  /// Call after a successful login, before [signedIn]: when the person who
  /// signed in is not the one whose unsent work is on this phone, that work
  /// and the offline answers are removed first, so nothing is sent under the
  /// wrong account. The same person gets their queue back (offline-first).
  Future<void> claimDevice() async {
    final store = ref.read(tokenStoreProvider);
    final userId = subjectOf(await store.readAccessToken());
    if (userId == null) return;
    final owner = await store.readOwner();
    if (owner != null && owner != userId) await _wipeUserData();
    await store.writeOwner(userId);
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
  void passwordChanged() =>
      state = Session(SessionStatus.authenticated, userName: state.userName);

  /// Refresh token was rejected: back to login.
  void expire() => _signedOut(SessionNotice.expired);

  /// Another device logged this one out (ATOL-211): back to login with a
  /// clear message.
  void deviceRevoked() => _signedOut(SessionNotice.deviceRevoked);

  /// Removes everything of the person who is leaving, so the next sign-in on
  /// this phone (possibly someone else) sees none of it: unsent writes, offline
  /// answers, the saved /me, and the unsent Post form.
  Future<void> _wipeUserData() async {
    await _bestEffort('wipe local database', () async {
      await ref.read(databaseProvider).clearUserData();
    });
    await _bestEffort('clear saved profile', () async {
      await ref.read(appConfigCacheProvider).clearUserData();
    });
    await _bestEffort('clear unsent Post form', () async {
      await ref.read(enquiryDraftStoreProvider).clear();
    });
    await _bestEffort('forget data owner', () async {
      await ref.read(tokenStoreProvider).writeOwner(null);
    });
  }

  /// Local clean-up on sign-out never blocks the sign-out itself.
  Future<void> _bestEffort(String what, Future<void> Function() step) async {
    try {
      await step();
    } on Object catch (e, st) {
      reportError(e, st, context: what);
    }
  }

  /// Session ended by the server. Device revoked: someone took this phone
  /// out of service, so everything goes. Expired: the same person usually
  /// signs in again, so the unsent queue and the Post form stay (offline-
  /// first) and only the cached answers go; [claimDevice] removes the queue
  /// if a different person signs in.
  void _signedOut(SessionNotice notice) {
    unawaited(
      notice == SessionNotice.deviceRevoked
          ? _wipeUserData()
          : _clearCachedAnswers(),
    );
    state = Session(SessionStatus.unauthenticated, notice: notice);
  }

  Future<void> _clearCachedAnswers() async {
    await _bestEffort('clear offline answers', () async {
      await ref.read(databaseProvider).clearJsonCache();
    });
    await _bestEffort('clear saved profile', () async {
      await ref.read(appConfigCacheProvider).clearUserData();
    });
  }

  /// Biometric unlock gave up: end this session (server logout, tokens
  /// cleared) so the password screen shows. Unsent items stay on the phone
  /// and go out after the next sign-in.
  /// The offline answer cache is cleared (the next person may differ); the
  /// unsent writes and the Post form stay by design.
  Future<void> requirePassword(SessionNotice notice) async {
    await ref.read(authRepositoryProvider).logout();
    state = Session(SessionStatus.unauthenticated, notice: notice);
    // the password screen shows at once; the clean-up follows
    unawaited(_clearCachedAnswers());
  }

  Future<void> logout() async {
    await ref.read(authRepositoryProvider).logout();
    await _wipeUserData();
    state = const Session(SessionStatus.unauthenticated);
  }
}

final sessionControllerProvider = NotifierProvider<SessionController, Session>(
  SessionController.new,
);

/// The `sub` (user id) of a JWT, read without verifying it (the server does
/// that); null when the token is missing or malformed.
String? subjectOf(String? jwt) {
  final parts = jwt?.split('.');
  if (parts == null || parts.length != 3) return null;
  try {
    final payload = utf8.decode(
      base64Url.decode(base64Url.normalize(parts[1])),
    );
    final sub = (jsonDecode(payload) as Map<String, dynamic>)['sub'];
    return sub is String && sub.isNotEmpty ? sub : null;
  } on Object {
    return null;
  }
}
