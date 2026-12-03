import 'package:atol_mobile/app/flavors/placeholder_screen.dart';
import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/features/auth/presentation/otp_screen.dart';
import 'package:atol_mobile/features/auth/presentation/phone_entry_screen.dart';
import 'package:atol_mobile/features/auth/presentation/staff_login_screen.dart';
import 'package:atol_mobile/features/enquiries/presentation/enquiry_quick_post_screen.dart';
import 'package:atol_mobile/features/fleet/presentation/fleet_screen.dart';
import 'package:atol_mobile/features/profile/presentation/devices_screen.dart';
import 'package:atol_mobile/features/requirements/presentation/add_vehicle_screen.dart';
import 'package:atol_mobile/features/requirements/presentation/requirement_detail_screen.dart';
import 'package:atol_mobile/features/team_requirements/presentation/team_requirements_screen.dart';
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
    // `atol://placement/{id}` deep link opens the same detail.
    GoRoute(
      path: '/placement/:id',
      redirect: (_, s) =>
          Routes.requirement('placement', s.pathParameters['id']!),
    ),
    GoRoute(
      path: '/requirements/:kind/:id',
      redirect: (_, s) {
        final k = s.pathParameters['kind'];
        return k == 'enquiry' || k == 'placement' ? null : Routes.home;
      },
      builder: (_, s) => RequirementDetailScreen(
        kind: s.pathParameters['kind']!,
        id: s.pathParameters['id']!,
      ),
    ),
    GoRoute(
      path: '/requirements/placement/:id/line/:lineNo/vehicle',
      redirect: (_, s) => int.tryParse(s.pathParameters['lineNo']!) == null
          ? Routes.home
          : null,
      builder: (_, s) => AddVehicleScreen(
        placementId: s.pathParameters['id']!,
        lineNo: int.parse(s.pathParameters['lineNo']!),
      ),
    ),
  ],
  Flavor.team => [
    GoRoute(path: Routes.login, builder: (_, _) => const StaffLoginScreen()),
    GoRoute(path: Routes.devices, builder: (_, _) => const DevicesScreen()),
    GoRoute(
      path: Routes.requirements,
      builder: (_, _) => const TeamRequirementsScreen(),
    ),
    GoRoute(
      path: Routes.enquiries,
      builder: (_, _) => const TeamRequirementsScreen(enquiriesOnly: true),
    ),
    GoRoute(
      path: Routes.enquiryNew,
      builder: (_, _) => const EnquiryQuickPostScreen(),
    ),
    GoRoute(path: Routes.fleet, builder: (_, _) => const FleetScreen()),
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
