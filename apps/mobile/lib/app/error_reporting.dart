import 'package:flutter/foundation.dart';

/// The single place every unexpected error goes through. Today it only logs
/// (debug builds); a crash reporter can be plugged in here later without
/// touching callers.
void reportError(Object error, StackTrace? stack, {String? context}) {
  if (kDebugMode) {
    debugPrint(
      'Unhandled error${context == null ? '' : ' ($context)'}: $error',
    );
    if (stack != null) debugPrint('$stack');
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
