import 'dart:async';

import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/features/auth/data/auth_repository_impl.dart';
import 'package:atol_mobile/features/auth/domain/auth_repository.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

enum SessionStatus { unknown, unauthenticated, authenticated }

@immutable
class Session {
  const Session(this.status, {this.userName});

  final SessionStatus status;
  final String? userName;
}

final authRepositoryProvider = Provider<AuthRepository>(
  (ref) => AuthRepositoryImpl(
    dio: ref.watch(dioProvider),
    tokenStore: ref.watch(tokenStoreProvider),
    flavor: ref.watch(flavorConfigProvider).flavor,
  ),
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
  void signedIn(AuthUser user) =>
      state = Session(SessionStatus.authenticated, userName: user.name);

  /// Refresh token was rejected: back to login.
  void expire() => state = const Session(SessionStatus.unauthenticated);

  Future<void> logout() async {
    await ref.read(authRepositoryProvider).logout();
    state = const Session(SessionStatus.unauthenticated);
  }
}

final sessionControllerProvider = NotifierProvider<SessionController, Session>(
  SessionController.new,
);
