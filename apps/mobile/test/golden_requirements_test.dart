// Test-only: fixtures are built at run time, so const does not apply.
// ignore_for_file: prefer_const_literals_to_create_immutables
// Screenshot (golden) tests for the S3 screens: partner requirement list,
// detail and add-vehicle; team requirements, own-fleet toggle, enquiry quick
// post; notification permission prompt. EN and HI at 100% and 130% text.
// Each case also asserts: no overflow, no truncated text, 48dp touch targets.
//
// Regenerate: flutter test --update-goldens test/golden_requirements_test.dart
import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/data/data_providers.dart';
import 'package:atol_mobile/core/data/json_cache.dart';
import 'package:atol_mobile/core/db/app_database.dart';
import 'package:atol_mobile/core/storage/token_store.dart';
import 'package:atol_mobile/features/enquiries/presentation/enquiry_quick_post_screen.dart';
import 'package:atol_mobile/features/fleet/data/fleet_providers.dart';
import 'package:atol_mobile/features/fleet/domain/fleet_vehicle.dart';
import 'package:atol_mobile/features/fleet/presentation/fleet_screen.dart';
import 'package:atol_mobile/features/notifications/presentation/notification_permission_screen.dart';
import 'package:atol_mobile/features/requirements/data/requirements_providers.dart';
import 'package:atol_mobile/features/requirements/domain/vendor_requirement.dart';
import 'package:atol_mobile/features/requirements/presentation/add_vehicle_screen.dart';
import 'package:atol_mobile/features/requirements/presentation/partner_requirements_screen.dart';
import 'package:atol_mobile/features/requirements/presentation/requirement_detail_screen.dart';
import 'package:atol_mobile/features/team_requirements/data/team_providers.dart';
import 'package:atol_mobile/features/team_requirements/data/team_requirements_repository.dart';
import 'package:atol_mobile/features/team_requirements/domain/team_requirement.dart';
import 'package:atol_mobile/features/team_requirements/presentation/team_requirements_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';

import 'helpers/a11y_checks.dart';
import 'helpers/pump_app.dart';

class _Case {
  const _Case(
    this.name,
    this.flavor,
    this.build,
    this.overrides, {
    this.height = 740,
    this.act,
  });

  final String name;
  final Flavor flavor;
  final Widget Function() build;
  final List<Override> Function(String lang) overrides;
  final double height;
  final Future<void> Function(WidgetTester)? act;
}

String _t(String lang, String en, String hi) => lang == 'hi' ? hi : en;

final _now = DateTime.utc(2026, 12, 3, 5);

List<VendorRequirementSummary> _partnerList(String lang) {
  VendorRequirementSummary p(
    String id,
    String no,
    String status,
    String from,
    String to,
    int qty, {
    bool opened = true,
    String priority = 'NORMAL',
  }) => VendorRequirementSummary.fromJson({
    'kind': 'PLACEMENT',
    'id': id,
    'number': no,
    'status': status.toUpperCase(),
    'priority': priority,
    'totalQty': qty,
    'loadingAt': '2026-12-05T04:30:00.000Z',
    'quoteDeadlineAt': '2026-12-04T10:00:00.000Z',
    'route': {'origin': from, 'destination': to},
    'vehicleType': '32 ft MXL',
    'opened': opened,
  });
  return [
    p(
      'p1',
      'PL-1042',
      'posted',
      _t(lang, 'Mumbai', 'मुंबई'),
      _t(lang, 'Delhi', 'दिल्ली'),
      2,
      opened: false,
      priority: 'URGENT',
    ),
    VendorRequirementSummary.fromJson({
      'kind': 'ENQUIRY',
      'id': 'e1',
      'number': 'EN-2081',
      'status': 'QUOTING',
      'priority': 'NORMAL',
      'totalQty': 3,
      'quoteDeadlineAt': '2026-12-04T12:00:00.000Z',
      'opened': true,
      'lines': [
        {
          'lineNo': 1,
          'qty': 2,
          'vehicleType': '20 ft',
          'loadingAt': '2026-12-06T04:00:00.000Z',
          'route': {
            'origin': _t(lang, 'Pune', 'पुणे'),
            'destination': _t(lang, 'Ahmedabad', 'अहमदाबाद'),
          },
        },
        {
          'lineNo': 2,
          'qty': 1,
          'vehicleType': '20 ft',
          'route': {
            'origin': _t(lang, 'Pune', 'पुणे'),
            'destination': _t(lang, 'Surat', 'सूरत'),
          },
        },
      ],
    }),
    p(
      'p2',
      'PL-1039',
      'vendor_selected',
      _t(lang, 'Nagpur', 'नागपुर'),
      _t(lang, 'Bengaluru', 'बेंगलुरु'),
      1,
    ),
  ];
}

VendorRequirementDetail _detail(String lang) =>
    VendorRequirementDetail.fromJson({
      'kind': 'PLACEMENT',
      'id': 'p2',
      'number': 'PL-1039',
      'status': 'PARTIALLY_PLACED',
      'priority': 'URGENT',
      'qtyRequired': 2,
      'loadingAt': '2026-12-05T04:30:00.000Z',
      'loadingPoint': _t(
        lang,
        'Gate 3, MIDC Butibori',
        'गेट 3, एमआईडीसी बूटीबोरी',
      ),
      'unloadingPoint': _t(
        lang,
        'Peenya Industrial Area',
        'पीन्या इंडस्ट्रियल एरिया',
      ),
      'quoteDeadlineAt': '2026-12-04T10:00:00.000Z',
      'remarks': _t(
        lang,
        'Tarpaulin needed. Call driver before loading.',
        'तिरपाल चाहिए। लोडिंग से पहले ड्राइवर कॉल करे।',
      ),
      'vehicleType': '32 ft MXL',
      'route': {
        'origin': _t(lang, 'Nagpur', 'नागपुर'),
        'destination': _t(lang, 'Bengaluru', 'बेंगलुरु'),
      },
      'myAllocations': [
        {
          'lineNo': 1,
          'status': 'SELECTED',
          'ratePaise': 8500000,
          'detailsReceived': false,
        },
        {
          'lineNo': 2,
          'status': 'CONFIRMED',
          'ratePaise': 8500000,
          'vehicleRegNo': 'MH40BG1234',
          'driverName': _t(lang, 'Ramesh Kumar', 'रमेश कुमार'),
          'driverMobile': '9876543210',
          'reportingAt': '2026-12-05T03:00:00.000Z',
          'detailsReceived': true,
        },
      ],
    });

OutboxEntry _entry(String path, {String? body, OutboxStatus? status}) =>
    OutboxEntry(
      id: path,
      idempotencyKey: path,
      method: 'POST',
      path: path,
      body: body,
      createdAt: _now,
      attempts: 0,
      status: status ?? OutboxStatus.pending,
    );

List<TeamRequirement> _team(String lang) => [
  TeamRequirement.fromEnquiry({
    'id': 'e1',
    'number': 'EN-2081',
    'status': 'QUOTING',
    'priority': 'URGENT',
    'totalQty': 3,
    'createdAt': '2026-12-03T04:00:00.000Z',
    'client': {'name': 'Tata Steel Ltd'},
    'enquiryLines': [
      {
        'qty': 2,
        'loadingAt': '2026-12-05T04:30:00.000Z',
        'vehicleType': {'name': '32 ft MXL'},
        'route': {
          'origin': {'name': _t(lang, 'Mumbai', 'मुंबई')},
          'destination': {'name': _t(lang, 'Delhi', 'दिल्ली')},
        },
      },
      {
        'qty': 1,
        'vehicleType': {'name': '32 ft MXL'},
        'route': {
          'origin': {'name': _t(lang, 'Mumbai', 'मुंबई')},
          'destination': {'name': _t(lang, 'Jaipur', 'जयपुर')},
        },
      },
    ],
  }),
  TeamRequirement.fromPlacement({
    'id': 'p1',
    'number': 'PL-1042',
    'status': 'PARTIALLY_PLACED',
    'priority': 'NORMAL',
    'qtyRequired': 4,
    'createdAt': '2026-12-02T04:00:00.000Z',
    'loadingAt': '2026-12-04T04:30:00.000Z',
    'client': {'name': 'Hindalco Industries'},
    'vehicleType': {'name': '20 ft'},
    'route': {
      'origin': {'name': _t(lang, 'Pune', 'पुणे')},
      'destination': {'name': _t(lang, 'Ahmedabad', 'अहमदाबाद')},
    },
  }),
  TeamRequirement.fromEnquiry({
    'id': 'e2',
    'number': 'EN-2079',
    'status': 'RATE_NOT_UPDATED',
    'totalQty': 1,
    'createdAt': '2026-12-01T04:00:00.000Z',
    'client': {'name': 'Reliance Retail'},
    'enquiryLines': [
      {
        'qty': 1,
        'vehicleType': {'name': 'Container 40 ft'},
        'route': {
          'origin': {'name': _t(lang, 'Nagpur', 'नागपुर')},
          'destination': {'name': _t(lang, 'Bengaluru', 'बेंगलुरु')},
        },
      },
    ],
  }),
];

List<FleetVehicle> _fleet(String lang) => [
  FleetVehicle.fromJson({
    'id': 'v1',
    'regNo': 'MH04AB1234',
    'vehicleType': {'name': '32 ft MXL'},
    'effectiveStatus': 'AVAILABLE',
    'currentLocation': {'name': _t(lang, 'Mumbai', 'मुंबई')},
    'stale': false,
  }),
  FleetVehicle.fromJson({
    'id': 'v2',
    'regNo': 'MH12XY9876',
    'vehicleType': {'name': '20 ft'},
    'effectiveStatus': 'ON_TRIP',
    'currentLocation': {'name': _t(lang, 'Pune', 'पुणे')},
    'stale': true,
  }),
  FleetVehicle.fromJson({
    'id': 'v3',
    'regNo': 'GJ01CD5555',
    'vehicleType': {'name': 'Container 40 ft'},
    'effectiveStatus': 'AVAILABLE',
  }),
];

final _cases = <_Case>[
  _Case(
    'partner_requirements',
    Flavor.partner,
    PartnerRequirementsScreen.new,
    (lang) => [
      vendorRequirementsProvider.overrideWith(
        (ref) async => Cached(_partnerList(lang)),
      ),
      unsentEntriesProvider.overrideWith(
        (ref) => Stream.value([
          _entry(
            '/vendor/requirements/placement/p2/allocations/1',
            body: '{"vehicleRegNo":"MH40BG1234"}',
          ),
        ]),
      ),
    ],
    height: 900,
  ),
  _Case(
    'partner_requirement_detail',
    Flavor.partner,
    () => const RequirementDetailScreen(kind: 'placement', id: 'p2'),
    (lang) => [
      vendorRequirementDetailProvider.overrideWith(
        (ref, key) async => Cached(_detail(lang)),
      ),
      unsentEntriesProvider.overrideWith((ref) => Stream.value(const [])),
    ],
    height: 1900,
  ),
  _Case(
    'partner_requirement_detail_not_sent',
    Flavor.partner,
    () => const RequirementDetailScreen(kind: 'placement', id: 'p2'),
    (lang) => [
      vendorRequirementDetailProvider.overrideWith(
        (ref, key) async => Cached(_detail(lang)),
      ),
      unsentEntriesProvider.overrideWith(
        (ref) => Stream.value([
          _entry(
            '/vendor/requirements/placement/p2/allocations/1',
            body:
                '{"vehicleRegNo":"MH40AA0001","driverName":"${_t(lang, 'Suresh', 'सुरेश')}","driverMobile":"9811122233"}',
          ),
        ]),
      ),
    ],
    height: 1900,
  ),
  _Case(
    'partner_add_vehicle',
    Flavor.partner,
    () => const AddVehicleScreen(placementId: 'p2', lineNo: 1),
    (lang) => [
      unsentEntriesProvider.overrideWith((ref) => Stream.value(const [])),
    ],
    height: 900,
    act: (t) async {
      await t.tap(find.byType(FilledButton).last);
      await t.pumpAndSettle();
    },
  ),
  _Case(
    'team_requirements',
    Flavor.team,
    () => const TeamRequirementsScreen(),
    (lang) => [
      teamRequirementsProvider.overrideWith(
        (ref) async => TeamRequirementsResult(items: _team(lang)),
      ),
    ],
    height: 1100,
  ),
  _Case(
    'fleet',
    Flavor.team,
    FleetScreen.new,
    (lang) => [
      fleetBoardProvider.overrideWith((ref) async => Cached(_fleet(lang))),
      unsentEntriesProvider.overrideWith(
        (ref) => Stream.value([
          _entry('/fleet/own/v3/status', body: '{"status":"MAINTENANCE"}'),
        ]),
      ),
    ],
    height: 1100,
  ),
  _Case(
    'enquiry_quick_post',
    Flavor.team,
    EnquiryQuickPostScreen.new,
    (lang) => const [],
    height: 1500,
    act: (t) async {
      await t.ensureVisible(find.byType(FilledButton).last);
      await t.tap(find.byType(FilledButton).last);
      await t.pumpAndSettle();
    },
  ),
  _Case(
    'notification_permission',
    Flavor.partner,
    NotificationPermissionScreen.new,
    (lang) => const [],
  ),
];

void main() {
  setUpAll(loadAppFonts);

  for (final c in _cases) {
    for (final lang in ['en', 'hi']) {
      for (final scale in [1.0, 1.3]) {
        final tag = '${c.name}_${lang}_${(scale * 100).round()}';
        testWidgets('golden + a11y: $tag', (t) async {
          t.view
            ..physicalSize = Size(360 * 2, c.height * 2)
            ..devicePixelRatio = 2;
          addTearDown(t.view.reset);
          await pumpApp(
            t,
            c.build(),
            flavor: c.flavor,
            language: lang,
            textScale: scale,
            overrides: [
              tokenStoreProvider.overrideWithValue(
                MemoryTokenStore()
                  ..refresh = 'r'
                  ..name = 'Ramesh Kumar',
              ),
              offlineProvider.overrideWith((ref) => Stream.value(false)),
              ...c.overrides(lang),
            ],
          );
          await t.pump(const Duration(milliseconds: 800));
          await t.pump(const Duration(milliseconds: 100));
          if (c.act != null) await c.act!(t);

          expect(t.takeException(), isNull, reason: 'overflow / build error');
          expectNoTruncation(t);
          expectTouchTargets(t);
          expectNoFieldOverlap(t);
          await expectLater(
            find.byType(MaterialApp),
            matchesGoldenFile('goldens/$tag.png'),
          );
        });
      }
    }
  }
}
