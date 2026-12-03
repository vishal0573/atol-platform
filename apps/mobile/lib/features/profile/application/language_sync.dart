import 'dart:async';

import 'package:atol_mobile/core/config/providers.dart';
import 'package:atol_mobile/core/db/outbox_repository.dart';
import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Keeps the profile language (`PATCH /me`) in step with the language the
/// user picks on the phone, so notifications and the web portal follow it.
/// The write goes through the outbox, so it is also sent after a restart or
/// when the phone is offline now; nothing is sent while signed out.
class LanguageSync {
  LanguageSync({
    required this.outbox,
    required this.dio,
    required this.isSignedIn,
  });

  final OutboxRepository outbox;
  final Dio dio;
  final Future<bool> Function() isSignedIn;

  /// Queues the change and tries to send it at once. Never throws: the
  /// language already changed on the phone, and a failed send stays queued.
  Future<void> push(String languageCode) async {
    try {
      if (!await isSignedIn()) return;
      await outbox.enqueue(
        method: 'PATCH',
        path: '/me',
        body: {'language': languageCode},
      );
      await outbox.flush(dio);
    } on Object {
      // Stays in the outbox (or is retried at next start).
    }
  }
}

final languageSyncProvider = Provider<LanguageSync>((ref) {
  final tokens = ref.watch(tokenStoreProvider);
  return LanguageSync(
    outbox: ref.watch(outboxRepositoryProvider),
    dio: ref.watch(dioProvider),
    isSignedIn: () async => await tokens.readRefreshToken() != null,
  );
});
