import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/errors/error_codes.dart';
import 'package:atol_mobile/core/errors/failure.dart';
import 'package:atol_mobile/core/storage/token_store.dart';
import 'package:atol_mobile/features/auth/application/session_controller.dart';
import 'package:atol_mobile/features/auth/domain/auth_repository.dart';
import 'package:atol_mobile/features/auth/domain/validators.dart';
import 'package:atol_mobile/features/auth/presentation/otp_screen.dart';
import 'package:atol_mobile/features/auth/presentation/phone_entry_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'fakes.dart';
import 'helpers/pump_app.dart';

void main() {
  group('mobile validator', () {
    test('accepts 10-digit Indian mobiles only', () {
      expect(isValidIndianMobile('9876543210'), isTrue);
      expect(isValidIndianMobile('6000000000'), isTrue);
      expect(isValidIndianMobile('5876543210'), isFalse);
      expect(isValidIndianMobile('987654321'), isFalse);
      expect(isValidIndianMobile('98765432101'), isFalse);
      expect(isValidIndianMobile('98765abcde'), isFalse);
    });
  });

  group('PhoneEntryScreen', () {
    testWidgets('rejects empty and short numbers, no API call', (t) async {
      final repo = FakeAuthRepository();
      await pumpApp(
        t,
        const PhoneEntryScreen(),
        overrides: [
          authRepositoryProvider.overrideWithValue(repo),
          tokenStoreProvider.overrideWithValue(MemoryTokenStore()),
        ],
      );
      await t.tap(find.text('Send OTP'));
      await t.pump();
      expect(find.text('Enter your mobile number'), findsOneWidget);

      await t.enterText(find.byKey(const Key('mobileField')), '12345');
      await t.tap(find.text('Send OTP'));
      await t.pump();
      expect(
        find.text('Enter a valid 10-digit mobile number'),
        findsOneWidget,
      );
      expect(repo.requestOtpCalls, 0);
    });

    testWidgets('shows validation in Hindi', (t) async {
      await pumpApp(
        t,
        const PhoneEntryScreen(),
        language: 'hi',
        overrides: [
          authRepositoryProvider.overrideWithValue(FakeAuthRepository()),
          tokenStoreProvider.overrideWithValue(MemoryTokenStore()),
        ],
      );
      await t.tap(find.text('OTP भेजें'));
      await t.pump();
      expect(find.text('अपना मोबाइल नंबर डालें'), findsOneWidget);
    });
  });

  group('OtpScreen', () {
    const args = OtpArgs(
      mobile: '9876543210',
      challenge: OtpChallenge(
        challengeId: 'c1',
        resendAfterSec: 30,
        expiresInSec: 300,
      ),
    );

    testWidgets('incomplete code shows error and does not call API', (t) async {
      final repo = FakeAuthRepository();
      await pumpApp(
        t,
        const OtpScreen(args: args),
        overrides: [
          authRepositoryProvider.overrideWithValue(repo),
          tokenStoreProvider.overrideWithValue(MemoryTokenStore()),
        ],
      );
      await t.enterText(find.byKey(const Key('otpField')), '123');
      await t.pump();
      await t.tap(find.text('Verify'));
      await t.pump();
      expect(find.text('Enter all 6 digits'), findsOneWidget);
      expect(repo.verifyCalls, 0);
      // Resend is locked while the timer runs.
      expect(find.text('Resend OTP in 30 s'), findsOneWidget);
    });

    testWidgets('6 digits verifies; wrong OTP shows localised error', (
      t,
    ) async {
      final repo = FakeAuthRepository()
        ..verifyFailure = const UnauthorizedFailure(
          code: ErrorCodes.otpInvalid,
        );
      await pumpApp(
        t,
        const OtpScreen(args: args),
        overrides: [
          authRepositoryProvider.overrideWithValue(repo),
          tokenStoreProvider.overrideWithValue(MemoryTokenStore()),
        ],
      );
      await t.enterText(find.byKey(const Key('otpField')), '123456');
      await t.pump();
      await t.pump();
      expect(repo.verifyCalls, 1);
      expect(repo.lastCode, '123456');
      expect(find.text('Wrong OTP. Check and try again.'), findsOneWidget);
    });

    testWidgets('resend timer counts down then enables resend', (t) async {
      await pumpApp(
        t,
        const OtpScreen(args: args),
        overrides: [
          authRepositoryProvider.overrideWithValue(FakeAuthRepository()),
          tokenStoreProvider.overrideWithValue(MemoryTokenStore()),
        ],
      );
      await t.pump(const Duration(seconds: 5));
      expect(find.text('Resend OTP in 25 s'), findsOneWidget);
      await t.pump(const Duration(seconds: 26));
      expect(find.text('Resend OTP'), findsOneWidget);
    });
  });
}
