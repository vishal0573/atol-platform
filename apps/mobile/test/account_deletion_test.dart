import 'dart:async';

import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/launch/contact_launcher.dart';
import 'package:atol_mobile/features/profile/application/account_deletion_providers.dart';
import 'package:atol_mobile/features/profile/data/account_deletion_repository.dart';
import 'package:atol_mobile/features/profile/domain/account_deletion.dart';
import 'package:atol_mobile/features/profile/presentation/account_deletion_screen.dart';
import 'package:atol_mobile/features/profile/presentation/profile_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';

import 'helpers/profile_api.dart';
import 'helpers/pump_app.dart';
import 'helpers/s5_overrides.dart' show FakeLauncher;

class FakeDeletionRepo implements AccountDeletionRepository {
  FakeDeletionRepo({this.current});

  AccountDeletionRequest? current;
  Failure? failLatest;
  Failure? failRequest;
  Completer<void>? gate;
  final requested = <String?>[];
  int cancels = 0;

  @override
  Future<AccountDeletionRequest?> latest() async {
    if (failLatest != null) throw failLatest!;
    return current;
  }

  @override
  Future<AccountDeletionRequest> request({String? reason}) async {
    requested.add(reason);
    await gate?.future;
    if (failRequest != null) throw failRequest!;
    return current = AccountDeletionRequest(
      id: 'r1',
      status: 'REQUESTED',
      requestedAt: DateTime.utc(2026, 12, 12),
    );
  }

  @override
  Future<void> cancel() async {
    cancels++;
    current = null;
  }
}

Future<void> _settle(WidgetTester t) async {
  for (var i = 0; i < 5; i++) {
    await t.pump(const Duration(milliseconds: 100));
  }
}

List<Override> _overrides(FakeDeletionRepo repo, {bool offline = false}) => [
  accountDeletionRepositoryProvider.overrideWithValue(repo),
  offlineProvider.overrideWith((ref) => Stream.value(offline)),
];

Future<void> _open(
  WidgetTester t,
  FakeDeletionRepo repo, {
  bool offline = false,
  String language = 'en',
}) async {
  t.view
    ..physicalSize = const Size(800, 2400)
    ..devicePixelRatio = 1;
  addTearDown(t.view.reset);
  await pumpApp(
    t,
    const AccountDeletionScreen(),
    language: language,
    overrides: _overrides(repo, offline: offline),
  );
  await _settle(t);
}

void main() {
  group('AccountDeletionScreen', () {
    testWidgets('explains, confirms, then sends the request once', (t) async {
      final repo = FakeDeletionRepo()..gate = Completer<void>();
      await _open(t, repo);
      expect(find.textContaining('within 30 days'), findsWidgets);
      expect(find.textContaining('Business records'), findsOneWidget);

      await t.enterText(find.byType(TextField), 'No longer needed');
      await t.tap(find.widgetWithText(FilledButton, 'Delete my account'));
      await _settle(t);
      expect(find.text('Delete your account?'), findsOneWidget);
      expect(repo.requested, isEmpty);

      await t.tap(find.text('Yes, delete'));
      await t.pump();
      await t.pump();
      expect(repo.requested, ['No longer needed']);

      // While the call is in flight the button is a spinner: no second send.
      expect(find.byType(CircularProgressIndicator), findsOneWidget);
      repo.gate!.complete();
      await _settle(t);
      expect(repo.requested, hasLength(1));
      expect(find.text('Deletion requested'), findsOneWidget);
      expect(find.text('Cancel request'), findsOneWidget);
    });

    testWidgets('Cancel in the dialog sends nothing', (t) async {
      final repo = FakeDeletionRepo();
      await _open(t, repo);
      await t.tap(find.widgetWithText(FilledButton, 'Delete my account'));
      await _settle(t);
      await t.tap(find.text('Cancel'));
      await _settle(t);
      expect(repo.requested, isEmpty);
      expect(find.text('Delete my account'), findsWidgets);
    });

    testWidgets('pending request shows status and can be cancelled', (t) async {
      final repo = FakeDeletionRepo(
        current: AccountDeletionRequest(
          id: 'r1',
          status: 'REQUESTED',
          requestedAt: DateTime.utc(2026, 12, 10),
        ),
      );
      await _open(t, repo);
      expect(find.text('Deletion requested'), findsOneWidget);
      expect(find.textContaining('10‑Dec‑2026'), findsOneWidget);
      await t.tap(find.text('Cancel request'));
      await _settle(t);
      expect(repo.cancels, 1);
      expect(find.text('Deletion requested'), findsNothing);
      expect(find.text('Delete my account'), findsWidgets);
    });

    testWidgets('offline: clear message and disabled action', (t) async {
      final repo = FakeDeletionRepo();
      await _open(t, repo, offline: true);
      expect(find.text('No internet'), findsOneWidget);
      final button = t.widget<FilledButton>(find.byType(FilledButton));
      expect(button.onPressed, isNull);
      expect(repo.requested, isEmpty);
    });

    testWidgets('load error shows retry', (t) async {
      final repo = FakeDeletionRepo()..failLatest = const NetworkFailure();
      await _open(t, repo);
      expect(find.text('Try again'), findsOneWidget);
      repo
        ..failLatest = null
        ..current = null;
      await t.tap(find.text('Try again'));
      await _settle(t);
      expect(find.text('Try again'), findsNothing);
      expect(find.byType(TextField), findsOneWidget);
    });

    testWidgets('failed request keeps the form and tells the person', (
      t,
    ) async {
      final repo = FakeDeletionRepo()..failRequest = const NetworkFailure();
      await _open(t, repo);
      await t.tap(find.widgetWithText(FilledButton, 'Delete my account'));
      await _settle(t);
      await t.tap(find.text('Yes, delete'));
      await _settle(t);
      expect(find.byType(SnackBar), findsOneWidget);
      expect(find.byType(TextField), findsOneWidget);
    });

    testWidgets('Hindi strings', (t) async {
      final repo = FakeDeletionRepo();
      await _open(t, repo, language: 'hi');
      expect(find.text('मेरा अकाउंट हटाएँ'), findsWidgets);
      expect(find.text('कारण (ज़रूरी नहीं)'), findsOneWidget);
    });
  });

  group('ProfileScreen rows', () {
    for (final flavor in Flavor.values) {
      testWidgets('privacy opens the web page (${flavor.key})', (t) async {
        final launcher = FakeLauncher();
        t.view
          ..physicalSize = const Size(800, 3000)
          ..devicePixelRatio = 1;
        addTearDown(t.view.reset);
        await pumpApp(
          t,
          const ProfileScreen(),
          flavor: flavor,
          overrides: [
            ...profileOverrides(
              ProfileApi(type: flavor.isPartner ? 'VENDOR' : 'STAFF'),
            ),
            externalLauncherProvider.overrideWithValue(launcher),
          ],
        );
        await _settle(t);
        final privacy = find.text('Privacy policy', skipOffstage: false);
        final delete = find.text('Delete my account', skipOffstage: false);
        expect(delete, findsOneWidget);
        await t.ensureVisible(privacy);
        await t.tap(privacy);
        await _settle(t);
        expect(launcher.opened.single.path, '/privacy');
      });
    }
  });
}
