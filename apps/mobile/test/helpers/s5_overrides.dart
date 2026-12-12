// Test doubles and provider overrides shared by the Sprint 5 widget and
// golden tests. Repositories are the real ones, running over the fake HTTP
// adapter of [S5Env], so a screen test also checks the request it sends.
import 'package:atol_mobile/core/launch/contact_launcher.dart';
import 'package:atol_mobile/core/voice/speech_input.dart';
import 'package:atol_mobile/features/ai/data/translate_repository.dart';
import 'package:atol_mobile/features/briefing/data/briefing_providers.dart';
import 'package:atol_mobile/features/briefing/data/briefing_repository.dart';
import 'package:atol_mobile/features/dashboard/data/dashboard_providers.dart';
import 'package:atol_mobile/features/dashboard/data/dashboard_repository.dart';
import 'package:atol_mobile/features/email/data/email_providers.dart';
import 'package:atol_mobile/features/email/data/email_repository.dart';
import 'package:atol_mobile/features/enquiries/data/enquiry_providers.dart';
import 'package:atol_mobile/features/enquiries/data/enquiry_repository.dart';
import 'package:atol_mobile/features/vendor_finder/data/finder_providers.dart';
import 'package:atol_mobile/features/vendor_finder/data/finder_repository.dart';
import 'package:flutter_riverpod/misc.dart' show Override;

import 's5_fixtures.dart';

/// Records the links the app tries to open instead of leaving the app.
class FakeLauncher implements ExternalLauncher {
  FakeLauncher({this.accepts = true});

  final bool accepts;
  final opened = <Uri>[];

  @override
  Future<bool> open(Uri uri) async {
    opened.add(uri);
    return accepts;
  }
}

/// Speech engine that "hears" a scripted phrase.
class FakeSpeech implements SpeechInput {
  FakeSpeech({
    this.phrase = '',
    this.available = true,
    this.permissionDenied = false,
  });

  @override
  final bool permissionDenied;

  String phrase;
  final bool available;
  String? localeUsed;
  int stops = 0;

  @override
  Future<bool> start({
    required String localeId,
    required void Function(String text, {required bool isFinal}) onResult,
    void Function()? onDone,
  }) async {
    localeUsed = localeId;
    if (!available) return false;
    // Like the real engine, the answer comes after start() has returned.
    Future<void>.delayed(
      const Duration(milliseconds: 50),
      () => onResult(phrase, isFinal: true),
    );
    return true;
  }

  @override
  Future<void> stop() async => stops++;
}

/// Repositories of every Sprint 5 feature over [e].
List<Override> s5Overrides(
  S5Env e, {
  FakeLauncher? launcher,
  FakeSpeech? speech,
}) => [
  dashboardRepositoryProvider.overrideWithValue(
    DashboardRepository(dio: e.dio, cache: e.cache),
  ),
  briefingRepositoryProvider.overrideWithValue(
    BriefingRepository(dio: e.dio, cache: e.cache),
  ),
  emailRepositoryProvider.overrideWithValue(
    EmailRepository(dio: e.dio, cache: e.cache),
  ),
  translateRepositoryProvider.overrideWithValue(TranslateRepository(e.dio)),
  finderRepositoryProvider.overrideWithValue(FinderRepository(e.dio)),
  enquiryRepositoryProvider.overrideWithValue(EnquiryRepository(e.dio)),
  if (launcher != null) externalLauncherProvider.overrideWithValue(launcher),
  if (speech != null) speechInputProvider.overrideWithValue(speech),
];
