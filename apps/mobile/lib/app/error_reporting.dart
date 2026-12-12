import 'package:atol_mobile/app/error_scrubber.dart';
import 'package:flutter/foundation.dart';
import 'package:sentry_flutter/sentry_flutter.dart';

/// True once Sentry is initialised (a DSN was supplied at build time).
/// Stays false in tests and in builds without `SENTRY_DSN`.
bool crashReportingEnabled = false;

/// Starts Sentry when [dsn] is set; returns whether it is on. An empty [dsn]
/// does nothing (local builds, tests). Privacy: no default PII, no request
/// bodies, no screenshots or view hierarchy; events and breadcrumbs pass
/// through the scrubbers first.
Future<bool> initCrashReporting({
  required String dsn,
  required String flavorKey,
  required String appEnv,
  String? release,
}) async {
  if (dsn.trim().isEmpty) {
    crashReportingEnabled = false;
    return false;
  }
  await SentryFlutter.init((o) {
    o
      ..dsn = dsn.trim()
      ..environment = '$flavorKey-$appEnv'
      ..release = release
      ..sendDefaultPii = false
      ..attachScreenshot = false
      ..attachViewHierarchy = false
      ..maxRequestBodySize = MaxRequestBodySize.never
      ..tracesSampleRate = 0
      ..beforeSend = scrubEvent
      ..beforeBreadcrumb = scrubBreadcrumb;
  });
  crashReportingEnabled = true;
  return true;
}

/// The single place every unexpected error goes through. Logs in debug
/// builds and, when crash reporting is on, sends the error to Sentry.
void reportError(Object error, StackTrace? stack, {String? context}) {
  if (kDebugMode) {
    debugPrint(
      'Unhandled error${context == null ? '' : ' ($context)'}: $error',
    );
    if (stack != null) debugPrint('$stack');
  }
  if (crashReportingEnabled) {
    Sentry.captureException(
      error,
      stackTrace: stack,
      withScope: context == null
          ? null
          : (scope) => scope.setTag('error_context', context),
    ).ignore();
  }
}

/// Routes Flutter framework and platform errors to [reportError] and keeps
/// the app running.
void installErrorHandlers() {
  FlutterError.onError = (details) {
    FlutterError.presentError(details);
    reportError(details.exception, details.stack, context: 'flutter');
  };
  PlatformDispatcher.instance.onError = (error, stack) {
    reportError(error, stack, context: 'platform');
    return true; // handled: do not crash
  };
}
