import 'package:atol_mobile/app/flavors/placeholder_screen.dart';
import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/features/auth/presentation/otp_screen.dart';
import 'package:atol_mobile/features/auth/presentation/phone_entry_screen.dart';
import 'package:atol_mobile/features/auth/presentation/staff_login_screen.dart';
import 'package:atol_mobile/features/profile/presentation/devices_screen.dart';
import 'package:go_router/go_router.dart';

/// Flavor-specific routes. Deep links (`atol://quote/{id}` etc.) land on the
/// stubs below; real screens replace them in later sprints.
List<RouteBase> flavorRoutes(Flavor flavor) => switch (flavor) {
  Flavor.partner => [
    GoRoute(path: Routes.login, builder: (_, _) => const PhoneEntryScreen()),
    GoRoute(
      path: Routes.otp,
      builder: (_, state) => OtpScreen(args: state.extra! as OtpArgs),
      redirect: (_, state) => state.extra is OtpArgs ? null : Routes.login,
    ),
    GoRoute(
      path: '/quote/:id',
      builder: (_, s) => PlaceholderScreen(id: s.pathParameters['id']!),
    ),
    GoRoute(
      path: '/placement/:id',
      builder: (_, s) => PlaceholderScreen(id: s.pathParameters['id']!),
    ),
  ],
  Flavor.team => [
    GoRoute(path: Routes.login, builder: (_, _) => const StaffLoginScreen()),
    GoRoute(path: Routes.devices, builder: (_, _) => const DevicesScreen()),
    GoRoute(
      path: '/task/:id',
      builder: (_, s) => PlaceholderScreen(id: s.pathParameters['id']!),
    ),
    GoRoute(
      path: '/inbox/:id',
      builder: (_, s) => PlaceholderScreen(id: s.pathParameters['id']!),
    ),
  ],
  Flavor.management => [
    GoRoute(path: Routes.login, builder: (_, _) => const StaffLoginScreen()),
    GoRoute(path: Routes.devices, builder: (_, _) => const DevicesScreen()),
    GoRoute(
      path: '/approval/:id',
      builder: (_, s) => PlaceholderScreen(id: s.pathParameters['id']!),
    ),
    GoRoute(
      path: '/escalation/:id',
      builder: (_, s) => PlaceholderScreen(id: s.pathParameters['id']!),
    ),
  ],
};
