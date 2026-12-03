import 'package:atol_mobile/l10n/app_localizations.dart';

/// API error codes that the API sends but the shared list (and so
/// `error_messages.g.dart`) does not have yet. Same rule: key `err_<code>`.
/// Move into the generated file when `packages/shared` adds them.
String? extraErrorMessage(AppLocalizations l, String code) {
  switch (code.toUpperCase()) {
    case 'CONFIRMATION_REQUIRED':
      return l.err_confirmation_required;
    case 'PIN_NOT_FOUND':
      return l.err_pin_not_found;
    case 'INVALID_PIN':
      return l.err_invalid_pin;
    case 'QTY_EXCEEDS_REMAINING':
      return l.err_qty_exceeds_remaining;
    case 'QTY_EXCEEDS_REQUIRED':
      return l.err_qty_exceeds_required;
    case 'NOT_OWN_FLEET':
      return l.err_not_own_fleet;
    case 'INVALID_DATE_RANGE':
      return l.err_invalid_date_range;
    case 'INVALID_MOBILE':
      return l.err_invalid_mobile;
    case 'INVALID_REG_NO':
      return l.err_invalid_reg_no;
    case 'LOADING_TIME_PASSED':
      return l.err_loading_time_passed;
    case 'VEHICLE_NOT_AVAILABLE':
      return l.err_vehicle_not_available;
    case 'REF_NOT_FOUND':
      return l.err_ref_not_found;
    case 'INVALID_TRANSITION':
      return l.err_invalid_transition;
  }
  return null;
}
