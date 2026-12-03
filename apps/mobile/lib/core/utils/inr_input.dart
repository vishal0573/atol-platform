import 'package:flutter/services.dart';

/// Keeps only digits and shows them with Indian grouping while typing:
/// 125000 becomes 1,25,000. The ₹ sign is drawn by the field as a prefix.
class IndianGroupingFormatter extends TextInputFormatter {
  const IndianGroupingFormatter();

  static String group(String digits) {
    if (digits.length <= 3) return digits;
    final last3 = digits.substring(digits.length - 3);
    var rest = digits.substring(0, digits.length - 3);
    final parts = <String>[];
    while (rest.length > 2) {
      parts.insert(0, rest.substring(rest.length - 2));
      rest = rest.substring(0, rest.length - 2);
    }
    if (rest.isNotEmpty) parts.insert(0, rest);
    return '${parts.join(',')},$last3';
  }

  /// Whole rupees typed in [text] (grouping ignored), or null when empty.
  static int? rupees(String text) {
    final d = text.replaceAll(RegExp(r'\D'), '');
    return d.isEmpty ? null : int.tryParse(d);
  }

  @override
  TextEditingValue formatEditUpdate(
    TextEditingValue oldValue,
    TextEditingValue newValue,
  ) {
    var digits = newValue.text.replaceAll(RegExp(r'\D'), '');
    if (digits.length > 9) digits = digits.substring(0, 9);
    digits = digits.replaceFirst(RegExp('^0+'), '');
    final text = group(digits);
    return TextEditingValue(
      text: text,
      selection: TextSelection.collapsed(offset: text.length),
    );
  }
}
