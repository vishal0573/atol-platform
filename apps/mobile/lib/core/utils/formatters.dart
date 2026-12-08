import 'package:flutter/widgets.dart';
import 'package:intl/intl.dart';

/// Indian number and date formats (en_IN): Rs 1,25,000 and 03-Dec-2026.
abstract final class Inr {
  static final NumberFormat _fmt = NumberFormat.currency(
    locale: 'en_IN',
    symbol: '₹',
    decimalDigits: 0,
  );

  /// Whole rupees.
  static String format(num rupees) => _fmt.format(rupees);

  /// Money is stored as integer paise on the API (`*Paise`).
  static String fromPaise(int paise) => _fmt.format(paise / 100);

  static final NumberFormat _count = NumberFormat.decimalPattern('en_IN');

  /// A plain count with Indian grouping: `1,25,000`.
  static String count(num n) => _count.format(n);

  static const double _lakh = 100000;
  static const double _crore = 10000000;

  /// Short money for tiles: `₹12.5 lakh` / `₹12.5 लाख`, `₹1.2 crore` /
  /// `₹1.2 करोड़`; below one lakh the full Indian grouping (`₹85,000`).
  static String compactPaise(int paise, {required bool hindi}) {
    final rupees = paise / 100;
    final abs = rupees.abs();
    String one(double v) {
      final s = v.toStringAsFixed(1);
      return s.endsWith('.0') ? s.substring(0, s.length - 2) : s;
    }

    if (abs >= _crore) {
      return '₹${one(rupees / _crore)} ${hindi ? 'करोड़' : 'crore'}';
    }
    if (abs >= _lakh) {
      return '₹${one(rupees / _lakh)} ${hindi ? 'लाख' : 'lakh'}';
    }
    return _fmt.format(rupees);
  }
}

abstract final class AtolDates {
  static final DateFormat _date = DateFormat('dd-MMM-yyyy', 'en_IN');
  static final DateFormat _clock = DateFormat('h:mm', 'en_IN');

  /// `dd-MMM-yyyy` in IST (UTC+5:30) regardless of the device zone.
  static DateTime toIst(DateTime t) =>
      t.toUtc().add(const Duration(hours: 5, minutes: 30));

  /// The hyphens are non-breaking (U+2011), so a date is never split over two
  /// lines ("03-" / "Dec-2026") when text wraps at large font sizes.
  static String date(DateTime t) => _date.format(toIst(t)).replaceAll('-', '‑');

  /// 12-hour time (design 04 s2.3): English `10:45 am`; Hindi `सुबह 10:45` with the
  /// day period 4:00-11:59 सुबह, 12:00-15:59 दोपहर, 16:00-19:59 शाम, 20:00-3:59 रात.
  /// (Dart's intl has no flexible day periods, so the four words live here.)
  static String time(DateTime t, {bool hindi = false}) {
    final ist = toIst(t);
    final clock = _clock.format(ist);
    final h = ist.hour;
    if (hindi) {
      final period = h >= 4 && h < 12
          ? 'सुबह'
          : h >= 12 && h < 16
          ? 'दोपहर'
          : h >= 16 && h < 20
          ? 'शाम'
          : 'रात';
      return '$period $clock';
    }
    return '$clock ${h < 12 ? 'am' : 'pm'}';
  }

  /// [time] in the language of the screen.
  static String timeOf(BuildContext context, DateTime t) =>
      time(t, hindi: Localizations.localeOf(context).languageCode == 'hi');
}
