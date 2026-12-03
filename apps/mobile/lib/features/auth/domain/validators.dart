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
