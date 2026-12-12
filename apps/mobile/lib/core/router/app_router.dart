import 'package:atol_mobile/app/flavors/flavor_routes.dart';
import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/features/announcements/presentation/announcement_detail_screen.dart';
import 'package:atol_mobile/features/announcements/presentation/announcements_screen.dart';
import 'package:atol_mobile/features/auth/application/session_controller.dart';
import 'package:atol_mobile/features/auth/presentation/change_password_screen.dart';
import 'package:atol_mobile/features/dashboard/presentation/management_home_screen.dart';
import 'package:atol_mobile/features/help/presentation/help_screen.dart';
import 'package:atol_mobile/features/help/presentation/tour_screen.dart';
import 'package:atol_mobile/features/notifications/presentation/notification_permission_screen.dart';
import 'package:atol_mobile/features/notifications/presentation/notifications_screen.dart';
import 'package:atol_mobile/features/outbox/presentation/outbox_screen.dart';
import 'package:atol_mobile/features/profile/presentation/account_deletion_screen.dart';
import 'package:atol_mobile/features/profile/presentation/profile_screen.dart';
import 'package:atol_mobile/features/requirements/presentation/partner_requirements_screen.dart';
import 'package:atol_mobile/features/team_requirements/presentation/team_home_screen.dart';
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

  /// Delete my account (all flavors; online only).
  static const accountDeletion = '/profile/delete-account';

  /// Staff "Forgot password" (team and management): identifier, then OTP and
  /// a new password.
  static const forgotPassword = '/forgot-password';
  static const resetPassword = '/reset-password';

  /// Forced after an administrator's temporary password: nothing else opens.
  static const changePassword = '/change-password';

  /// Management: approvals queue and one approval (pass the item as `extra`).
  static const approvals = '/approvals';
  static const approvalDetail = '/approvals/detail';

  /// Management, administrators only: users and one user (`extra`).
  static const users = '/users';
  static const userDetail = '/users/detail';

  /// Team: own-branch requirements, enquiries, quick post and own fleet.
  static const requirements = '/requirements';
  static const enquiries = '/enquiries';
  static const enquiryNew = '/enquiries/new';
  static const fleet = '/fleet';

  /// Explained notification-permission screen (ATOL-324).
  static const notificationPermission = '/notifications/permission';

  /// Notification inbox (all flavors); not the permission screen above.
  static const notifications = '/notifications';

  /// Partner: my quotes.
  static const myQuotes = '/quotes';

  /// Partner: my vehicles and when each is free; the second takes the
  /// `PartnerVehicle` as `extra`.
  static const myVehicles = '/my-vehicles';
  static const vehicleAvailability = '/my-vehicles/availability';
  static const addMyVehicle = '/my-vehicles/add';

  /// Change history of one record (`entity` is the API name, e.g. `Task`).
  static String recordHistory(String entity, String id) =>
      '/history/$entity/$id';

  /// Team and management: tasks.
  static const tasks = '/tasks';
  static String task(String id) => '/task/$id';

  /// Team: vendor finder (ATOL-523).
  static const vendors = '/vendors';

  /// Management: unanswered emails and one thread's summary (ATOL-509).
  static const emails = '/emails';
  static String emailThread(String id) => '/emails/$id';

  /// Unsent items (all flavors).
  static const outbox = '/outbox';

  /// Team: WhatsApp conversations assigned to me.
  static const whatsapp = '/whatsapp';
  static String waThread(String id) => '/whatsapp/$id';

  /// Announcements inbox and one announcement (all flavors, ATOL-619).
  static const announcements = '/announcements';
  static String announcement(String id) => '/announcements/$id';

  /// Help centre and the guided tour (all flavors, ATOL-619).
  static const help = '/help';
  static const tour = '/tour';
  static const tourAgain = '/tour?force=1';

  /// Partner: own score and the broker leaderboard (ATOL-604).
  static const score = '/score';
  static const leaderboard = '/score/leaderboard';

  /// Team: placements on the map list and "near the pick-up" (ATOL-631).
  static const map = '/map';
  static const nearby = '/map/nearby';

  /// Partner: one-screen quote on a requirement (edit when [quoteId] is set).
  static String quote(String kind, String id, {String? quoteId}) =>
      '/requirements/$kind/$id/quote${quoteId == null ? '' : '?quote=$quoteId'}';

  /// Team: assisted quote entry (pass the `TeamRequirement` as `extra`).
  static String assisted(String kind, String id) =>
      '/requirements/$kind/$id/assisted';

  /// Partner: detail of a requirement; [kind] is `enquiry` or `placement`.
  static String requirement(String kind, String id) =>
      '/requirements/$kind/$id';

  static String addVehicle(String placementId, int lineNo) =>
      '/requirements/placement/$placementId/line/$lineNo/vehicle';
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
  bool mustChangePassword = false,
}) {
  final path = location.path;
  final atAuth =
      path == Routes.login ||
      path == Routes.otp ||
      path == Routes.forgotPassword ||
      path == Routes.resetPassword;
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
      if (mustChangePassword) {
        return path == Routes.changePassword ? null : Routes.changePassword;
      }
      if (path == Routes.changePassword) return Routes.home;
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
  if (p == Routes.splash ||
      p == Routes.login ||
      p == Routes.otp ||
      p == Routes.forgotPassword ||
      p == Routes.resetPassword ||
      p == '/') {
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
      mustChangePassword: ref
          .read(sessionControllerProvider)
          .mustChangePassword,
    ),
    routes: [
      GoRoute(
        path: Routes.splash,
        builder: (_, _) =>
            const Scaffold(body: Center(child: CircularProgressIndicator())),
      ),
      GoRoute(
        path: Routes.home,
        builder: (_, _) => switch (config.flavor) {
          Flavor.partner => const PartnerRequirementsScreen(),
          Flavor.team => const TeamHomeScreen(),
          Flavor.management => const ManagementHomeScreen(),
        },
      ),
      GoRoute(
        path: Routes.notificationPermission,
        builder: (_, _) => const NotificationPermissionScreen(),
      ),
      GoRoute(
        path: Routes.notifications,
        builder: (_, _) => const NotificationsScreen(),
      ),
      GoRoute(
        path: Routes.announcements,
        builder: (_, _) => const AnnouncementsScreen(),
      ),
      GoRoute(
        path: '/announcements/:id',
        builder: (_, s) =>
            AnnouncementDetailScreen(id: s.pathParameters['id']!),
      ),
      GoRoute(path: Routes.help, builder: (_, _) => const HelpScreen()),
      GoRoute(
        path: Routes.tour,
        builder: (_, s) =>
            TourScreen(force: s.uri.queryParameters['force'] == '1'),
      ),
      GoRoute(path: Routes.outbox, builder: (_, _) => const OutboxScreen()),
      GoRoute(
        path: Routes.changePassword,
        builder: (_, _) => const ChangePasswordScreen(),
      ),
      GoRoute(path: Routes.profile, builder: (_, _) => const ProfileScreen()),
      GoRoute(
        path: Routes.accountDeletion,
        builder: (_, _) => const AccountDeletionScreen(),
      ),
      ...flavorRoutes(config.flavor),
    ],
  );
  ref.onDispose(router.dispose);
  return router;
});
