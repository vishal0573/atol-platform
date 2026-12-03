import 'package:atol_mobile/app/flavors/flavor_routes.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/features/auth/application/session_controller.dart';
import 'package:atol_mobile/features/home/presentation/home_screen.dart';
import 'package:atol_mobile/features/profile/presentation/profile_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

abstract final class Routes {
  static const splash = '/splash';
  static const login = '/login';
  static const otp = '/otp';
  static const home = '/home';
  static const profile = '/profile';
  static const devices = '/devices';
}

/// Notifies go_router when the session changes so `redirect` re-runs.
class _SessionListenable extends ChangeNotifier {
  void ping() => notifyListeners();
}

/// Pure redirect rule (unit-testable): returns the location to go to, or
/// null to stay. Unauthenticated users are sent to login and the originally
/// requested location (e.g. a deep link) is kept in `from`.
String? authRedirect({
  required SessionStatus status,
  required Uri location,
}) {
  final path = location.path;
  final atAuth = path == Routes.login || path == Routes.otp;
  switch (status) {
    case SessionStatus.unknown:
      return path == Routes.splash
          ? null
          : Uri(
              path: Routes.splash,
              queryParameters: _from(location),
            ).toString();
    case SessionStatus.unauthenticated:
      if (atAuth) return null;
      return Uri(
        path: Routes.login,
        queryParameters: _from(location),
      ).toString();
    case SessionStatus.authenticated:
      if (atAuth || path == Routes.splash) {
        final from = location.queryParameters['from'];
        return (from != null && from.startsWith('/') && !from.startsWith('//'))
            ? from
            : Routes.home;
      }
      return null;
  }
}

Map<String, String>? _from(Uri location) {
  final existing = location.queryParameters['from'];
  if (existing != null) return {'from': existing};
  final p = location.path;
  if (p == Routes.splash || p == Routes.login || p == Routes.otp || p == '/') {
    return null;
  }
  return {'from': location.toString()};
}

final routerProvider = Provider<GoRouter>((ref) {
  final config = ref.watch(flavorConfigProvider);
  final listenable = _SessionListenable();
  ref
    ..listen<Session>(sessionControllerProvider, (_, _) => listenable.ping())
    ..onDispose(listenable.dispose);

  final router = GoRouter(
    initialLocation: Routes.home,
    refreshListenable: listenable,
    redirect: (context, state) => authRedirect(
      status: ref.read(sessionControllerProvider).status,
      location: state.uri,
    ),
    routes: [
      GoRoute(
        path: Routes.splash,
        builder: (_, _) =>
            const Scaffold(body: Center(child: CircularProgressIndicator())),
      ),
      GoRoute(path: Routes.home, builder: (_, _) => const HomeScreen()),
      GoRoute(path: Routes.profile, builder: (_, _) => const ProfileScreen()),
      ...flavorRoutes(config.flavor),
    ],
  );
  ref.onDispose(router.dispose);
  return router;
});
