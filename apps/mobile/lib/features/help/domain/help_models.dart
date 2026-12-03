import 'package:atol_mobile/core/data/api_support.dart';
import 'package:flutter/foundation.dart';

/// One help video (`GET /help-videos`). The API sends one video per screen,
/// in the person's language when there is one.
@immutable
class HelpVideo {
  const HelpVideo({
    required this.id,
    required this.screenKey,
    required this.title,
    this.url,
    this.hasFile = false,
  });

  factory HelpVideo.fromJson(Map<String, dynamic> j) => HelpVideo(
    id: j['id'] as String,
    screenKey: asString(j['screenKey']) ?? '',
    title: asString(j['title']) ?? '',
    url: asString(j['url']),
    hasFile: j['hasFile'] == true,
  );

  final String id;
  final String screenKey;
  final String title;

  /// Hosted https link, or null when only an uploaded file exists.
  final String? url;
  final bool hasFile;
}

/// One step of the guided tour; [text] is in the user's language.
@immutable
class TourStep {
  const TourStep({required this.n, required this.screen, required this.text});

  factory TourStep.fromJson(Map<String, dynamic> j) => TourStep(
    n: (j['n'] as num?)?.toInt() ?? 0,
    screen: asString(j['screen']) ?? '',
    text: asString(j['text']) ?? '',
  );

  final int n;
  final String screen;
  final String text;
}

/// `GET /help/tour?app=` (HelpService.currentTour). [show] is true when the
/// person has not seen this version yet (or the tour was forced).
@immutable
class HelpTour {
  const HelpTour({
    required this.code,
    required this.version,
    required this.seen,
    required this.show,
    required this.steps,
    this.helpdeskPhone,
  });

  /// Null when the answer is `{ tour: null }` (no tour for this app).
  static HelpTour? fromJson(Object? body) {
    final t = asJsonMap(body)['tour'];
    if (t is! Map) return null;
    final j = t.cast<String, dynamic>();
    final steps = [
      for (final s in (j['steps'] as List?) ?? const [])
        if (s is Map) TourStep.fromJson(s.cast<String, dynamic>()),
    ]..sort((a, b) => a.n.compareTo(b.n));
    return HelpTour(
      code: asString(j['code']) ?? '',
      version: (j['version'] as num?)?.toInt() ?? 1,
      seen: j['seen'] == true,
      show: j['show'] == true,
      steps: steps,
      helpdeskPhone: asString(j['helpdeskPhone']),
    );
  }

  final String code;
  final int version;
  final bool seen;
  final bool show;
  final List<TourStep> steps;
  final String? helpdeskPhone;
}
