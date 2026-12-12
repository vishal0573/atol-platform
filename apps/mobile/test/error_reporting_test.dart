import 'package:atol_mobile/app/error_reporting.dart';
import 'package:atol_mobile/app/error_scrubber.dart';
import 'package:atol_mobile/core/config/env.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sentry_flutter/sentry_flutter.dart';

void main() {
  group('scrubText', () {
    test('removes phone numbers in common spellings', () {
      for (final raw in [
        '+91 98111 00001',
        '09811100001',
        '98111-00001',
        '9811100001',
      ]) {
        final out = scrubText('call $raw now');
        expect(out, 'call [phone] now', reason: raw);
      }
    });

    test('removes emails', () {
      expect(scrubText('mail ramesh.k@atol.in failed'), 'mail [email] failed');
    });

    test('removes bearer tokens, JWTs and long secrets', () {
      expect(
        scrubText('Authorization: Bearer abc.def'),
        'Authorization: [token]',
      );
      expect(
        scrubText('Authorization: Bearer abc.def'),
        isNot(contains('abc')),
      );
      const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl';
      expect(scrubText('got $jwt back'), 'got [token] back');
      final hex = 'a1' * 20;
      expect(scrubText('key $hex'), 'key [token]');
    });

    test('keeps ordinary text', () {
      const text = 'Bad state: No element in list of 3 vehicles';
      expect(scrubText(text), text);
    });
  });

  group('scrubEvent', () {
    test('cleans request, user, message, exceptions and breadcrumbs', () {
      final event = SentryEvent(
        message: SentryMessage('failed for 9811100001'),
        exceptions: [SentryException(type: 'X', value: 'a@b.com broke')],
        user: SentryUser(id: 'u1', email: 'a@b.com', ipAddress: '1.2.3.4'),
        request: SentryRequest(url: 'https://x/y?token=abc', data: {'a': 1}),
        extra: {'mobile': '9811100001'},
        breadcrumbs: [
          Breadcrumb(
            message: 'tap 9811100001',
            data: {'body': 'secret', 'route': '/home'},
          ),
        ],
      );
      final out = scrubEvent(event, Hint())!;
      expect(out.request, isNull);
      expect(out.user!.id, 'u1');
      expect(out.user!.email, isNull);
      expect(out.user!.ipAddress, isNull);
      expect(out.message!.formatted, 'failed for [phone]');
      expect(out.exceptions!.single.value, '[email] broke');
      expect(out.extra, isNull);
      final crumb = out.breadcrumbs!.single;
      expect(crumb.message, 'tap [phone]');
      expect(crumb.data, {'route': '/home'});
    });

    test('scrubBreadcrumb passes null through', () {
      expect(scrubBreadcrumb(null, Hint()), isNull);
    });
  });

  group('crash reporting switch', () {
    test('stays off and does not start Sentry without a DSN', () async {
      final on = await initCrashReporting(
        dsn: '  ',
        flavorKey: 'team',
        appEnv: 'test',
      );
      expect(on, isFalse);
      expect(crashReportingEnabled, isFalse);
      // Must not throw or touch Sentry while disabled.
      reportError(StateError('boom'), StackTrace.current, context: 'test');
    });

    test('SENTRY_DSN defaults to empty', () {
      expect(Env.sentryDsn, isEmpty);
    });
  });

  group('Env.resolveWebBaseUrl', () {
    test('uses the explicit value without trailing slash', () {
      expect(
        Env.resolveWebBaseUrl('https://atol.example.com/', 'https://a/api/v1'),
        'https://atol.example.com',
      );
    });

    test('falls back to the API origin', () {
      expect(
        Env.resolveWebBaseUrl('', 'https://api.atol.example.com/api/v1'),
        'https://api.atol.example.com',
      );
      expect(
        Env.resolveWebBaseUrl('', 'http://10.0.2.2:3000/api/v1'),
        'http://10.0.2.2:3000',
      );
    });
  });
}
