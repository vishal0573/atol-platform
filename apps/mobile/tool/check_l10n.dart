// Fails (exit 1) when app_en.arb and app_hi.arb differ in keys or in
// placeholder names. Run: dart run tool/check_l10n.dart
import 'dart:convert';
import 'dart:io';

Map<String, dynamic> _load(String path) =>
    jsonDecode(File(path).readAsStringSync()) as Map<String, dynamic>;

Set<String> _keys(Map<String, dynamic> arb) =>
    arb.keys.where((k) => !k.startsWith('@')).toSet();

/// Placeholder names used in a message, e.g. {name} or {count, plural, ...}.
Set<String> _placeholders(String message) {
  final out = <String>{};
  // First identifier inside each top-level brace group, plus nested ones.
  for (final m in RegExp(r'\{\s*([A-Za-z_]\w*)\s*[,}]').allMatches(message)) {
    out.add(m.group(1)!);
  }
  return out;
}

void main(List<String> args) {
  final dir = args.isNotEmpty ? args.first : 'l10n';
  final en = _load('$dir/app_en.arb');
  final hi = _load('$dir/app_hi.arb');
  final enKeys = _keys(en);
  final hiKeys = _keys(hi);
  final problems = <String>[];

  for (final k in enKeys.difference(hiKeys)) {
    problems.add('Missing in app_hi.arb: $k');
  }
  for (final k in hiKeys.difference(enKeys)) {
    problems.add('Missing in app_en.arb: $k');
  }
  for (final k in enKeys.intersection(hiKeys)) {
    final e = _placeholders(en[k] as String);
    final h = _placeholders(hi[k] as String);
    if (e.difference(h).isNotEmpty || h.difference(e).isNotEmpty) {
      problems.add('Placeholder mismatch in $k: en=$e hi=$h');
    }
    if ((hi[k] as String).trim().isEmpty) problems.add('Empty Hindi text: $k');
  }

  if (problems.isEmpty) {
    stdout.writeln('l10n OK: ${enKeys.length} keys in EN and HI.');
    return;
  }
  problems.forEach(stderr.writeln);
  exit(1);
}
