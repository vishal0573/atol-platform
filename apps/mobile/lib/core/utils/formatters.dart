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
}

abstract final class AtolDates {
  static final DateFormat _date = DateFormat('dd-MMM-yyyy', 'en_IN');
  static final DateFormat _time = DateFormat('hh:mm a', 'en_IN');

  /// `dd-MMM-yyyy` in IST (UTC+5:30) regardless of the device zone.
  static DateTime toIst(DateTime t) =>
      t.toUtc().add(const Duration(hours: 5, minutes: 30));

  static String date(DateTime t) => _date.format(toIst(t));
  static String time(DateTime t) => _time.format(toIst(t));
}
