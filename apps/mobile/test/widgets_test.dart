import 'package:atol_mobile/core/config/flavor_config.dart';
import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/l10n/locale_controller.dart';
import 'package:atol_mobile/core/widgets/big_button.dart';
import 'package:atol_mobile/core/widgets/language_switch.dart';
import 'package:atol_mobile/core/widgets/not_sent_chip.dart';
import 'package:atol_mobile/core/widgets/rate_cell.dart';
import 'package:atol_mobile/core/widgets/state_views.dart';
import 'package:atol_mobile/core/widgets/status_chip.dart';
import 'package:atol_mobile/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers/pump_app.dart';

void main() {
  group('StatusChip', () {
    testWidgets('shows icon + text (EN) from the master table', (t) async {
      await pumpApp(
        t,
        const Scaffold(
          body: StatusChip(entity: 'placement', status: 'fully_placed'),
        ),
      );
      expect(find.text('Fully placed'), findsOneWidget);
      expect(find.byIcon(Icons.local_shipping), findsOneWidget);
      expect(find.bySemanticsLabel('Fully placed'), findsOneWidget);
    });

    testWidgets('shows Hindi label', (t) async {
      await pumpApp(
        t,
        const Scaffold(
          body: StatusChip(entity: 'enquiry', status: 'rate_not_updated'),
        ),
        language: 'hi',
      );
      expect(find.text('रेट अपडेट नहीं'), findsOneWidget);
      expect(find.byIcon(Icons.error), findsOneWidget);
    });
  });

  testWidgets('BigButton is at least 56dp and blocks taps while loading', (
    t,
  ) async {
    var taps = 0;
    await pumpApp(
      t,
      Scaffold(
        body: Center(
          child: BigButton(label: 'Go', onPressed: () => taps++),
        ),
      ),
    );
    expect(
      t.getSize(find.byType(FilledButton)).height,
      greaterThanOrEqualTo(56),
    );
    await t.tap(find.text('Go'));
    expect(taps, 1);

    await t.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: BigButton(label: 'Go', loading: true, onPressed: () => taps++),
        ),
      ),
    );
    await t.tap(find.byType(FilledButton), warnIfMissed: false);
    expect(taps, 1);
  });

  group('state views', () {
    testWidgets('ErrorView shows localised message and retries', (t) async {
      var retried = 0;
      await pumpApp(
        t,
        Scaffold(
          body: ErrorView(
            failure: const ClientFailure(
              status: 422,
              code: 'QUOTE_DEADLINE_PASSED',
            ),
            onRetry: () => retried++,
          ),
        ),
      );
      expect(find.text('Quote time is over.'), findsOneWidget);
      await t.tap(find.text('Try again'));
      expect(retried, 1);
    });

    testWidgets('ErrorView for offline and ForbiddenView', (t) async {
      await pumpApp(
        t,
        const Scaffold(body: ErrorView(failure: NetworkFailure())),
      );
      expect(find.byIcon(Icons.cloud_off), findsOneWidget);
      await pumpApp(t, const Scaffold(body: ForbiddenView()));
      expect(find.text('You do not have access'), findsOneWidget);
    });

    testWidgets('NotSentChip shows icon and text', (t) async {
      await pumpApp(t, const Scaffold(body: NotSentChip()));
      expect(find.text('Not sent - will send when online'), findsOneWidget);
      expect(find.byIcon(Icons.cloud_off), findsOneWidget);
    });
  });

  group('RateCell', () {
    testWidgets('shows Indian grouping from paise, a hint and a dash', (
      t,
    ) async {
      await pumpApp(
        t,
        const Scaffold(
          body: Column(
            children: [
              RateCell(
                label: 'Rate',
                ratePaise: 12500000,
                hint: 'Last 1,20,000',
              ),
              RateCell(label: 'Other', ratePaise: null),
            ],
          ),
        ),
        textScale: 1.3,
      );
      expect(find.text('₹1,25,000'), findsOneWidget);
      expect(find.text('Last 1,20,000'), findsOneWidget);
      expect(find.text('-'), findsOneWidget);
      expect(t.takeException(), isNull);
    });
  });

  group('LanguageSwitch', () {
    testWidgets('rebuilds instantly and persists the choice', (t) async {
      final container = await pumpApp(
        t,
        Scaffold(
          body: Column(
            children: [
              const LanguageSwitch(),
              Builder(
                builder: (c) => Text(AppLocalizations.of(c).auth_sign_in),
              ),
            ],
          ),
        ),
      );
      expect(find.text('Sign in'), findsOneWidget);

      await t.tap(find.text('हिन्दी'));
      await t.pumpAndSettle();
      expect(find.text('साइन इन'), findsOneWidget);
      expect(container.read(localeProvider).languageCode, 'hi');
      expect(
        container.read(sharedPreferencesProvider).getString('language'),
        'hi',
      );

      await t.tap(find.text('English'));
      await t.pumpAndSettle();
      expect(find.text('Sign in'), findsOneWidget);
    });

    testWidgets('restores the saved language', (t) async {
      await pumpApp(
        t,
        Builder(builder: (c) => Text(AppLocalizations.of(c).auth_sign_in)),
        language: 'hi',
        flavor: Flavor.team,
      );
      expect(find.text('साइन इन'), findsOneWidget);
    });
  });

  testWidgets('layout survives 130% text scale in Hindi', (t) async {
    await pumpApp(
      t,
      const Scaffold(
        body: Column(
          children: [
            LanguageSwitch(),
            Expanded(
              child: ErrorView(failure: ServerFailure(status: 500)),
            ),
          ],
        ),
      ),
      language: 'hi',
      textScale: 1.3,
    );
    expect(t.takeException(), isNull);
  });
}
