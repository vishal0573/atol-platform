// Home tiles follow what /me says the user may do (permissions and the
// approvals flag). The server still refuses everything else.
import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/storage/token_store.dart';
import 'package:atol_mobile/features/announcements/data/announcements_providers.dart';
import 'package:atol_mobile/features/approvals/data/approvals_providers.dart';
import 'package:atol_mobile/features/approvals/domain/approval_models.dart';
import 'package:atol_mobile/features/dashboard/presentation/management_home_screen.dart';
import 'package:atol_mobile/features/profile/application/me_providers.dart';
import 'package:atol_mobile/features/profile/domain/models.dart';
import 'package:atol_mobile/features/team_requirements/data/team_requirements_repository.dart';
import 'package:atol_mobile/features/team_requirements/presentation/team_home_screen.dart';
import 'package:atol_mobile/features/team_requirements/presentation/team_requirements_screen.dart';
import 'package:drift/drift.dart' show driftRuntimeOptions;
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';

import 'helpers/fake_api.dart';
import 'helpers/pump_app.dart';
import 'helpers/s5_fixtures.dart';
import 'helpers/s5_overrides.dart';

MeProfile _me(
  Set<String> permissions, {
  bool canDecideApprovals = false,
  List<String> roleCodes = const ['OPS_EXEC'],
}) => MeProfile(
  id: 'u1',
  type: 'STAFF',
  name: 'Ramesh Kumar',
  language: 'en',
  roleCodes: roleCodes,
  permissions: permissions,
  canDecideApprovals: canDecideApprovals,
);

Future<void> _settle(WidgetTester t) async {
  await t.pump(const Duration(milliseconds: 600));
  await t.pump(const Duration(milliseconds: 600));
}

PendingApproval _pending() => PendingApproval(
  key: 'DEADLINE_EXTENSION:r1',
  type: ApprovalType.deadlineExtension,
  entityId: 'r1',
  title: 'ENQ-1',
  requestedAt: DateTime.utc(2026, 12, 3),
  approvePath: '/approvals/r1/approve',
  rejectPath: '/approvals/r1/reject',
);

void main() {
  driftRuntimeOptions.dontWarnAboutMultipleDatabases = true;

  group('team home tiles', () {
    Future<void> pumpTeam(WidgetTester t, MeProfile me) async {
      t.view
        ..physicalSize = const Size(720, 3600)
        ..devicePixelRatio = 2;
      addTearDown(t.view.reset);
      await pumpApp(
        t,
        const TeamHomeScreen(),
        flavor: Flavor.team,
        overrides: [
          tokenStoreProvider.overrideWithValue(
            MemoryTokenStore()..refresh = 'r',
          ),
          offlineProvider.overrideWith((ref) => Stream.value(false)),
          unsentEntriesProvider.overrideWith((ref) => Stream.value(const [])),
          meProvider.overrideWith((ref) async => me),
          unreadAnnouncementsProvider.overrideWithValue(0),
        ],
      );
      await _settle(t);
    }

    testWidgets('operations executive gets no New enquiry tile', (t) async {
      await pumpTeam(
        t,
        _me({'enquiries.view', 'tasks.view', 'placements.view'}),
      );
      expect(find.text('New enquiry'), findsNothing);
      expect(find.text('Enquiries'), findsOneWidget);
      expect(find.text('Tasks'), findsOneWidget);
      // not held: hidden, not just failing
      expect(find.text('Own fleet'), findsNothing);
      expect(find.text('WhatsApp'), findsNothing);
      expect(find.text('Vendor finder'), findsNothing);
      expect(find.text('Map'), findsNothing);
      // open to every signed-in user
      expect(find.text('Help'), findsOneWidget);
    });

    testWidgets('a poster sees New enquiry', (t) async {
      await pumpTeam(
        t,
        _me({'enquiries.view', 'enquiries.create', 'enquiries.post'}),
      );
      expect(find.text('New enquiry'), findsOneWidget);
    });

    testWidgets('create without post is not enough for New enquiry', (
      t,
    ) async {
      await pumpTeam(t, _me({'enquiries.view', 'enquiries.create'}));
      expect(find.text('New enquiry'), findsNothing);
    });

    testWidgets('every gated tile shows for the permission that opens it', (
      t,
    ) async {
      await pumpTeam(
        t,
        _me({
          'tasks.view',
          'wa.inbox',
          'placements.view',
          'enquiries.view',
          'finder.view',
          'ownfleet.update',
          'maps.view',
        }),
      );
      for (final label in [
        'Tasks',
        'WhatsApp',
        'My requirements',
        'Enquiries',
        'Vendor finder',
        'Own fleet',
        'Map',
      ]) {
        expect(find.text(label), findsOneWidget, reason: label);
      }
    });

    testWidgets('without a profile (not loaded) no gated tile shows', (
      t,
    ) async {
      t.view
        ..physicalSize = const Size(720, 3600)
        ..devicePixelRatio = 2;
      addTearDown(t.view.reset);
      await pumpApp(
        t,
        const TeamHomeScreen(),
        flavor: Flavor.team,
        overrides: [
          tokenStoreProvider.overrideWithValue(
            MemoryTokenStore()..refresh = 'r',
          ),
          offlineProvider.overrideWith((ref) => Stream.value(false)),
          unsentEntriesProvider.overrideWith((ref) => Stream.value(const [])),
          meProvider.overrideWith((ref) => Future<MeProfile>.error('x')),
          unreadAnnouncementsProvider.overrideWithValue(0),
        ],
      );
      await _settle(t);
      expect(find.text('New enquiry'), findsNothing);
      expect(find.text('Tasks'), findsNothing);
      expect(find.text('Help'), findsOneWidget);
    });
  });

  testWidgets('enquiry list hides its New enquiry button without rights', (
    t,
  ) async {
    const result = TeamRequirementsResult(items: []);
    Future<void> pump({required bool canPost}) async {
      await pumpApp(
        t,
        Scaffold(
          body: TeamRequirementsList(
            result: result,
            enquiriesOnly: true,
            onNew: () {},
            canPost: canPost,
          ),
        ),
        flavor: Flavor.team,
      );
    }

    await pump(canPost: false);
    expect(find.text('New enquiry'), findsNothing);
    await t.pumpWidget(const SizedBox());
    await pump(canPost: true);
    expect(find.text('New enquiry'), findsOneWidget);
  });

  group('management home tiles', () {
    Future<void> pumpMgmt(
      WidgetTester t,
      MeProfile me, {
      List<PendingApproval> pending = const [],
    }) async {
      t.view
        ..physicalSize = const Size(720, 5200)
        ..devicePixelRatio = 2;
      addTearDown(t.view.reset);
      final e = S5Env(
        routed({
          'GET /dashboards/management-app': (o) =>
              jsonResponse(403, problem('FORBIDDEN', 403)),
          'GET /ai/briefing': (o) =>
              jsonResponse(403, problem('FORBIDDEN', 403)),
          'GET /email/digest': (o) =>
              jsonResponse(403, problem('FORBIDDEN', 403)),
        }),
      );
      await pumpApp(
        t,
        const ManagementHomeScreen(),
        flavor: Flavor.management,
        overrides: <Override>[
          tokenStoreProvider.overrideWithValue(
            MemoryTokenStore()..refresh = 'r',
          ),
          offlineProvider.overrideWith((ref) => Stream.value(false)),
          unsentEntriesProvider.overrideWith((ref) => Stream.value(const [])),
          meProvider.overrideWith((ref) async => me),
          pendingApprovalsProvider.overrideWith(
            (ref) async => Cached(PendingApprovals(pending)),
          ),
          ...s5Overrides(e),
        ],
      );
      await _settle(t);
    }

    testWidgets(
      'a Director who only decides extensions still gets Approvals with a count',
      (t) async {
        await pumpMgmt(
          t,
          _me(
            {'tasks.view'},
            canDecideApprovals: true,
            roleCodes: ['DIRECTOR'],
          ),
          pending: [_pending()],
        );
        expect(find.text('Approvals'), findsOneWidget);
        expect(find.text('1 waiting'), findsOneWidget);
      },
    );

    testWidgets(
      'no approvals flag: no Approvals tile; no tasks.view: no Tasks',
      (
        t,
      ) async {
        await pumpMgmt(t, _me({'vendors.approve'}));
        expect(find.text('Approvals'), findsNothing);
        expect(find.text('Tasks'), findsNothing);
        expect(find.text('Help'), findsOneWidget);
      },
    );
  });
}
