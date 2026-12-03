/// Indian mobile numbers: 10 digits starting with 6-9.
final RegExp _indianMobile = RegExp(r'^[6-9]\d{9}$');

bool isValidIndianMobile(String input) => _indianMobile.hasMatch(input.trim());

/// Keeps only digits (drops spaces, dashes and a leading +91 / 0).
String normaliseMobileInput(String input) {
  var d = input.replaceAll(RegExp(r'\D'), '');
  if (d.length == 12 && d.startsWith('91')) d = d.substring(2);
  if (d.length == 11 && d.startsWith('0')) d = d.substring(1);
  return d;
}

/// Phone for display (design 04 s2.1): `919811100001` -> `98111 00001`.
/// Anything that is not an Indian 10-digit number is shown as it came.
String formatMobile(String? input) {
  if (input == null || input.trim().isEmpty) return '';
  final d = normaliseMobileInput(input);
  return d.length == 10 ? '${d.substring(0, 5)} ${d.substring(5)}' : input;
}
