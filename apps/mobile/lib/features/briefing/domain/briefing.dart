import 'package:atol_mobile/core/data/api_support.dart';
import 'package:flutter/foundation.dart';

@immutable
class BriefingBullet {
  const BriefingBullet({required this.text, this.refs = const []});

  factory BriefingBullet.fromJson(Map<String, dynamic> j) => BriefingBullet(
    text: asString(j['text']) ?? '',
    refs: [
      for (final r in (j['refs'] as List? ?? const []))
        if (r is String) r,
    ],
  );

  final String text;

  /// References like `EML-1` or `PL-1042`; see [Briefing.target].
  final List<String> refs;
}

@immutable
class BriefingSection {
  const BriefingSection({required this.title, required this.bullets});

  factory BriefingSection.fromJson(Map<String, dynamic> j) => BriefingSection(
    title: asString(j['title']) ?? '',
    bullets: [
      for (final b in (j['bullets'] as List? ?? const []))
        if (b is Map) BriefingBullet.fromJson(b.cast<String, dynamic>()),
    ],
  );

  final String title;
  final List<BriefingBullet> bullets;
}

/// Where a briefing reference leads.
@immutable
class BriefingTarget {
  const BriefingTarget({required this.type, required this.id});

  /// `EmailThread` or `Task` (the only records the app can open).
  final String type;
  final String id;
}

/// Today's briefing (`GET /ai/briefing`, the `AiBriefing` row). `source` is
/// `AI` or `PLAIN` (the same figures as a list when AI is off).
@immutable
class Briefing {
  const Briefing({
    required this.headline,
    required this.sections,
    required this.source,
    this.language = 'en',
    this.refMap = const {},
    this.forDate,
  });

  factory Briefing.fromJson(Map<String, dynamic> j) {
    final c = (j['content'] as Map?)?.cast<String, dynamic>() ?? const {};
    final refs = <String, BriefingTarget>{};
    final rm = c['refMap'];
    if (rm is Map) {
      for (final e in rm.entries) {
        final v = e.value;
        if (v is Map && v['type'] is String && v['id'] is String) {
          refs[e.key.toString()] = BriefingTarget(
            type: v['type'] as String,
            id: v['id'] as String,
          );
        }
      }
    }
    return Briefing(
      headline: asString(c['headline']) ?? '',
      sections: [
        for (final s in (c['sections'] as List? ?? const []))
          if (s is Map) BriefingSection.fromJson(s.cast<String, dynamic>()),
      ],
      source: asString(j['source']) ?? 'PLAIN',
      language: asString(j['language']) ?? asString(c['language']) ?? 'en',
      refMap: refs,
      forDate: asString(j['forDate']),
    );
  }

  final String headline;
  final List<BriefingSection> sections;
  final String source;
  final String language;
  final Map<String, BriefingTarget> refMap;
  final String? forDate;

  bool get fromAi => source == 'AI';

  /// The record the first known reference of [b] points to.
  BriefingTarget? target(BriefingBullet b) {
    for (final r in b.refs) {
      final t = refMap[r];
      if (t != null) return t;
    }
    return null;
  }
}
