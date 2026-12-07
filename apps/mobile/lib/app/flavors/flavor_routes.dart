import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/router/app_router.dart';
import 'package:atol_mobile/features/approvals/domain/approval_models.dart';
import 'package:atol_mobile/features/approvals/presentation/approval_detail_screen.dart';
import 'package:atol_mobile/features/approvals/presentation/approvals_screen.dart';
import 'package:atol_mobile/features/auth/presentation/forgot_password_screen.dart';
import 'package:atol_mobile/features/auth/presentation/otp_screen.dart';
import 'package:atol_mobile/features/auth/presentation/phone_entry_screen.dart';
import 'package:atol_mobile/features/auth/presentation/reset_password_screen.dart';
import 'package:atol_mobile/features/auth/presentation/staff_login_screen.dart';
import 'package:atol_mobile/features/email/presentation/email_list_screen.dart';
import 'package:atol_mobile/features/email/presentation/email_thread_screen.dart';
import 'package:atol_mobile/features/enquiries/presentation/enquiry_quick_post_screen.dart';
import 'package:atol_mobile/features/fleet/domain/partner_vehicle.dart';
import 'package:atol_mobile/features/fleet/presentation/add_my_vehicle_screen.dart';
import 'package:atol_mobile/features/fleet/presentation/fleet_screen.dart';
import 'package:atol_mobile/features/fleet/presentation/my_vehicles_screen.dart';
import 'package:atol_mobile/features/fleet/presentation/vehicle_availability_screen.dart';
import 'package:atol_mobile/features/geo/domain/map_points.dart';
import 'package:atol_mobile/features/geo/presentation/map_screen.dart';
import 'package:atol_mobile/features/geo/presentation/nearby_screen.dart';
import 'package:atol_mobile/features/history/presentation/record_history_screen.dart';
import 'package:atol_mobile/features/profile/presentation/devices_screen.dart';
import 'package:atol_mobile/features/quotes/presentation/assisted_quote_screen.dart';
import 'package:atol_mobile/features/quotes/presentation/my_quotes_screen.dart';
import 'package:atol_mobile/features/quotes/presentation/quote_screen.dart';
import 'package:atol_mobile/features/requirements/presentation/add_vehicle_screen.dart';
import 'package:atol_mobile/features/requirements/presentation/requirement_detail_screen.dart';
import 'package:atol_mobile/features/scorecard/presentation/leaderboard_screen.dart';
import 'package:atol_mobile/features/scorecard/presentation/my_score_screen.dart';
import 'package:atol_mobile/features/tasks/presentation/task_detail_screen.dart';
import 'package:atol_mobile/features/tasks/presentation/tasks_screen.dart';
import 'package:atol_mobile/features/team_requirements/domain/team_requirement.dart';
import 'package:atol_mobile/features/team_requirements/presentation/team_requirements_screen.dart';
import 'package:atol_mobile/features/users/domain/user_models.dart';
import 'package:atol_mobile/features/users/presentation/user_detail_screen.dart';
import 'package:atol_mobile/features/users/presentation/users_screen.dart';
import 'package:atol_mobile/features/vendor_finder/presentation/vendor_finder_screen.dart';
import 'package:atol_mobile/features/whatsapp/presentation/wa_conversations_screen.dart';
import 'package:atol_mobile/features/whatsapp/presentation/wa_thread_screen.dart';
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
    // `atol://quote/{id}`: the quote id does not say which requirement it
    // belongs to, so it opens the list of my quotes.
    GoRoute(path: '/quote/:id', redirect: (_, _) => Routes.myQuotes),
    GoRoute(path: Routes.myQuotes, builder: (_, _) => const MyQuotesScreen()),
    GoRoute(
      path: Routes.myVehicles,
      builder: (_, _) => const MyVehiclesScreen(),
    ),
    GoRoute(
      path: Routes.addMyVehicle,
      builder: (_, _) => const AddMyVehicleScreen(),
    ),
    GoRoute(
      path: Routes.vehicleAvailability,
      builder: (_, s) =>
          VehicleAvailabilityScreen(vehicle: s.extra! as PartnerVehicle),
      redirect: (_, s) => s.extra is PartnerVehicle ? null : Routes.myVehicles,
    ),
    GoRoute(path: Routes.score, builder: (_, _) => const MyScoreScreen()),
    GoRoute(
      path: Routes.leaderboard,
      builder: (_, _) => const LeaderboardScreen(),
    ),
    GoRoute(
      path: '/requirements/:kind/:id/quote',
      redirect: (_, s) {
        final k = s.pathParameters['kind'];
        return k == 'enquiry' || k == 'placement' ? null : Routes.home;
      },
      builder: (_, s) => QuoteScreen(
        kind: s.pathParameters['kind']!,
        id: s.pathParameters['id']!,
        quoteId: s.uri.queryParameters['quote'],
      ),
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
    GoRoute(
      path: Routes.forgotPassword,
      builder: (_, _) => const ForgotPasswordScreen(),
    ),
    GoRoute(
      path: Routes.resetPassword,
      builder: (_, s) => ResetPasswordScreen(args: s.extra! as ResetArgs),
      redirect: (_, s) => s.extra is ResetArgs ? null : Routes.forgotPassword,
    ),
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
    GoRoute(path: Routes.map, builder: (_, _) => const MapScreen()),
    GoRoute(
      path: Routes.nearby,
      redirect: (_, s) => s.extra is MapRequirement ? null : Routes.map,
      builder: (_, s) => NearbyScreen(requirement: s.extra! as MapRequirement),
    ),
    GoRoute(
      path: Routes.vendors,
      builder: (_, _) => const VendorFinderScreen(),
    ),
    GoRoute(path: Routes.tasks, builder: (_, _) => const TasksScreen()),
    GoRoute(
      path: '/task/:id',
      builder: (_, s) => TaskDetailScreen(id: s.pathParameters['id']!),
    ),
    GoRoute(
      path: Routes.whatsapp,
      builder: (_, _) => const WaConversationsScreen(),
    ),
    GoRoute(
      path: '/whatsapp/:id',
      builder: (_, s) => WaThreadScreen(id: s.pathParameters['id']!),
    ),
    GoRoute(
      path: '/inbox/:id',
      redirect: (_, s) => Routes.waThread(s.pathParameters['id']!),
    ),
    GoRoute(
      path: '/requirements/:kind/:id/assisted',
      redirect: (_, s) =>
          s.extra is TeamRequirement ? null : Routes.requirements,
      builder: (_, s) =>
          AssistedQuoteScreen(requirement: s.extra! as TeamRequirement),
    ),
  ],
  Flavor.management => [
    GoRoute(path: Routes.login, builder: (_, _) => const StaffLoginScreen()),
    GoRoute(
      path: Routes.forgotPassword,
      builder: (_, _) => const ForgotPasswordScreen(),
    ),
    GoRoute(
      path: Routes.resetPassword,
      builder: (_, s) => ResetPasswordScreen(args: s.extra! as ResetArgs),
      redirect: (_, s) => s.extra is ResetArgs ? null : Routes.forgotPassword,
    ),
    GoRoute(path: Routes.devices, builder: (_, _) => const DevicesScreen()),
    GoRoute(path: Routes.tasks, builder: (_, _) => const TasksScreen()),
    GoRoute(
      path: '/task/:id',
      builder: (_, s) => TaskDetailScreen(id: s.pathParameters['id']!),
    ),
    GoRoute(
      path: '/history/:entity/:id',
      builder: (_, s) => RecordHistoryScreen(
        entity: s.pathParameters['entity']!,
        id: s.pathParameters['id']!,
      ),
    ),
    GoRoute(path: Routes.emails, builder: (_, _) => const EmailListScreen()),
    GoRoute(
      path: '${Routes.emails}/:id',
      builder: (_, s) => EmailThreadScreen(id: s.pathParameters['id']!),
    ),
    // Deep links from the email summary and the briefing notification.
    GoRoute(path: '/email', redirect: (_, s) => Routes.emails),
    GoRoute(path: '/briefing', redirect: (_, _) => Routes.home),
    GoRoute(
      path: Routes.approvals,
      builder: (_, _) => const ApprovalsScreen(),
    ),
    GoRoute(
      path: Routes.approvalDetail,
      builder: (_, s) =>
          ApprovalDetailScreen(approval: s.extra! as PendingApproval),
      redirect: (_, s) => s.extra is PendingApproval ? null : Routes.approvals,
    ),
    // Notification deep links: the queue shows the item.
    GoRoute(path: '/approval/:id', redirect: (_, _) => Routes.approvals),
    // An escalation push carries the task id: the task detail has the ladder
    // with acknowledge, reassign and call.
    GoRoute(
      path: '/escalation/:id',
      redirect: (_, s) => Routes.task(s.pathParameters['id']!),
    ),
    GoRoute(path: Routes.users, builder: (_, _) => const UsersScreen()),
    GoRoute(
      path: Routes.userDetail,
      builder: (_, s) => UserDetailScreen(user: s.extra! as ManagedUser),
      redirect: (_, s) => s.extra is ManagedUser ? null : Routes.users,
    ),
  ],
};
