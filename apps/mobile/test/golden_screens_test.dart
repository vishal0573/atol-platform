// Test-only: case list uses closures, so const constructors do not apply.
// ignore_for_file: prefer_const_constructors
// Screenshot (golden) tests for login, OTP and home in EN/HI at 100% and 130%
// text scale. Besides the pixel comparison each case asserts: no layout
// overflow, no truncated text, and touch targets of at least 48dp.
//
// Regenerate: flutter test --update-goldens test/golden_screens_test.dart
// Goldens are rendered with the bundled Noto fonts; they are platform
// sensitive, so regenerate on the machine/CI image that checks them.
import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/storage/token_store.dart';
import 'package:atol_mobile/features/auth/application/session_controller.dart';
import 'package:atol_mobile/features/auth/domain/auth_repository.dart';
import 'package:atol_mobile/features/auth/presentation/otp_screen.dart';
import 'package:atol_mobile/features/auth/presentation/phone_entry_screen.dart';
import 'package:atol_mobile/features/auth/presentation/staff_login_screen.dart';
import 'package:atol_mobile/features/home/presentation/demo_requirements.dart';
import 'package:atol_mobile/features/home/presentation/home_screen.dart';
import 'package:atol_mobile/features/profile/presentation/devices_screen.dart';
import 'package:atol_mobile/features/profile/presentation/profile_screen.dart';
import 'package:atol_mobile/features/update/presentation/upgrade_required_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';

import 'fakes.dart';
import 'helpers/a11y_checks.dart' show expectNoFieldOverlap;
import 'helpers/profile_api.dart';
import 'helpers/pump_app.dart';

const _otpArgs = OtpArgs(
  mobile: '9876543210',
  challenge: OtpChallenge(
    challengeId: 'c1',
    resendAfterSec: 30,
    expiresInSec: 300,
  ),
);

class _Case {
  const _Case(this.name, this.flavor, this.build, {this.overrides});
  final String name;
  final Flavor flavor;
  final Widget Function() build;
  final List<Override> Function()? overrides;
}

/// Login after another phone logged this one out (ATOL-211).
class _RevokedSession extends SessionController {
  @override
  Session build() => const Session(
    SessionStatus.unauthenticated,
    notice: SessionNotice.deviceRevoked,
  );
}

final _cases = <_Case>[
  _Case('login_partner', Flavor.partner, PhoneEntryScreen.new),
  _Case('otp_partner', Flavor.partner, () => const OtpScreen(args: _otpArgs)),
  _Case('login_team', Flavor.team, StaffLoginScreen.new),
  _Case('home_partner', Flavor.partner, HomeScreen.new),
  _Case('home_management', Flavor.management, HomeScreen.new),
  _Case(
    'login_team_revoked',
    Flavor.team,
    StaffLoginScreen.new,
    overrides: () => [
      sessionControllerProvider.overrideWith(_RevokedSession.new),
      tokenStoreProvider.overrideWithValue(MemoryTokenStore()),
      offlineProvider.overrideWith((ref) => Stream.value(false)),
    ],
  ),
  _Case(
    'profile_team',
    Flavor.team,
    ProfileScreen.new,
    overrides: () => profileOverrides(ProfileApi()),
  ),
  _Case(
    'profile_management',
    Flavor.management,
    ProfileScreen.new,
    overrides: () => profileOverrides(ProfileApi()),
  ),
  _Case(
    'profile_partner',
    Flavor.partner,
    ProfileScreen.new,
    overrides: () => profileOverrides(ProfileApi(type: 'VENDOR')),
  ),
  _Case(
    'devices_team',
    Flavor.team,
    DevicesScreen.new,
    overrides: () => profileOverrides(ProfileApi()),
  ),
  _Case(
    'upgrade_required',
    Flavor.team,
    () => const UpgradeRequiredScreen(info: UpgradeInfo(minVersion: '1.5.0')),
    overrides: () => profileOverrides(ProfileApi()),
  ),
];

/// Every tappable control must be at least 48x48 logical pixels.
void _expectTouchTargets(WidgetTester t) {
  final finders = [
    find.byType(FilledButton),
    find.byType(OutlinedButton),
    find.byType(TextButton),
    find.byType(IconButton),
    find.byType(SegmentedButton<String>),
    find.byType(TextFormField),
  ];
  for (final f in finders) {
    for (final e in f.evaluate()) {
      final size = t.getSize(find.byWidget(e.widget).first);
      expect(
        size.height,
        greaterThanOrEqualTo(48),
        reason: '${e.widget.runtimeType} is ${size.height}dp high',
      );
      if (e.widget is! TextFormField) {
        expect(size.width, greaterThanOrEqualTo(48));
      }
    }
  }
}

/// No paragraph may be cut off (ellipsis / max-lines) at this text scale.
/// Text inside Material input decorations is skipped: the framework lays out
/// hidden floating-label copies there that report false positives.
void _expectNoTruncation(WidgetTester t) {
  void visit(RenderObject o) {
    if (o.runtimeType.toString().contains('RenderDecoration')) return;
    if (o is RenderParagraph) {
      expect(
        o.didExceedMaxLines,
        isFalse,
        reason: 'Truncated text: "${o.text.toPlainText()}"',
      );
    }
    o.visitChildren(visit);
  }

  visit(t.binding.renderViews.first);
}

void main() {
  setUpAll(loadAppFonts);

  for (final c in _cases) {
    for (final lang in ['en', 'hi']) {
      for (final scale in [1.0, 1.3]) {
        final tag = '${c.name}_${lang}_${(scale * 100).round()}';
        testWidgets('golden + a11y: $tag', (t) async {
          t.view
            ..physicalSize = const Size(360 * 2, 740 * 2)
            ..devicePixelRatio = 2;
          addTearDown(t.view.reset);
          await pumpApp(
            t,
            c.build(),
            flavor: c.flavor,
            language: lang,
            textScale: scale,
            overrides: [
              authRepositoryProvider.overrideWithValue(FakeAuthRepository()),
              unsentCountProvider.overrideWith((ref) => Stream.value(1)),
              ...?c.overrides?.call(),
              if (c.overrides == null) ...[
                tokenStoreProvider.overrideWithValue(
                  MemoryTokenStore()
                    ..refresh = 'r'
                    ..name = 'Ramesh Kumar',
                ),
                offlineProvider.overrideWith((ref) => Stream.value(false)),
              ],
            ],
          );
          // Let the session restore and the demo list finish loading.
          await t.pump(const Duration(milliseconds: 800));
          await t.pump(const Duration(milliseconds: 100));

          expect(t.takeException(), isNull, reason: 'overflow / build error');
          _expectNoTruncation(t);
          _expectTouchTargets(t);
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
