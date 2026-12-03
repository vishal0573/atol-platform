// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class AppLocalizationsEn extends AppLocalizations {
  AppLocalizationsEn([String locale = 'en']) : super(locale);

  @override
  String get common_retry => 'Try again';

  @override
  String get common_cancel => 'Cancel';

  @override
  String get common_continue => 'Continue';

  @override
  String get common_logout => 'Log out';

  @override
  String get common_language => 'Language';

  @override
  String get common_demo_data => 'Demo data - not real';

  @override
  String get common_loading => 'Loading';

  @override
  String get lang_english => 'English';

  @override
  String get lang_hindi => 'हिन्दी';

  @override
  String get auth_partner_title => 'Sign in with your mobile number';

  @override
  String get auth_partner_subtitle => 'We will send a 6-digit OTP';

  @override
  String get auth_mobile_label => 'Mobile number';

  @override
  String get auth_mobile_required => 'Enter your mobile number';

  @override
  String get auth_mobile_invalid => 'Enter a valid 10-digit mobile number';

  @override
  String get auth_send_otp => 'Send OTP';

  @override
  String get auth_otp_title => 'Enter OTP';

  @override
  String auth_otp_sent_to(String mobile) {
    return 'We sent a 6-digit OTP to +91 $mobile';
  }

  @override
  String get auth_otp_incomplete => 'Enter all 6 digits';

  @override
  String get auth_otp_verify => 'Verify';

  @override
  String get auth_otp_resend => 'Resend OTP';

  @override
  String auth_otp_resend_in(int seconds) {
    return 'Resend OTP in $seconds s';
  }

  @override
  String get auth_otp_change_number => 'Change number';

  @override
  String get auth_staff_title => 'Sign in';

  @override
  String get auth_staff_subtitle => 'Use your ATOL email or mobile number';

  @override
  String get auth_identifier_label => 'Email or mobile number';

  @override
  String get auth_identifier_required => 'Enter your email or mobile number';

  @override
  String get auth_password_label => 'Password';

  @override
  String get auth_password_required => 'Enter your password';

  @override
  String get auth_password_show => 'Show password';

  @override
  String get auth_password_hide => 'Hide password';

  @override
  String get auth_sign_in => 'Sign in';

  @override
  String home_greeting(String name) {
    return 'Hello, $name';
  }

  @override
  String get home_requirements_title => 'My requirements';

  @override
  String get home_demo_banner =>
      'Demo data for preview. Real requirements will appear here in a later release.';

  @override
  String get home_empty_title => 'No requirements yet';

  @override
  String get home_empty_body => 'New requirements will show up here.';

  @override
  String home_demo_route(String from, String to) {
    return '$from to $to';
  }

  @override
  String home_demo_rate(String rate) {
    return 'Rate $rate';
  }

  @override
  String home_demo_due(String date) {
    return 'Quote by $date';
  }

  @override
  String get home_demo_show_error => 'Show error state';

  @override
  String get outbox_not_sent => 'Not sent - will send when online';

  @override
  String get outbox_failed => 'Could not send - tap to retry';

  @override
  String outbox_pending_count(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count items waiting to send',
      one: '1 item waiting to send',
    );
    return '$_temp0';
  }

  @override
  String get state_empty_title => 'Nothing here yet';

  @override
  String get state_error_title => 'Something went wrong';

  @override
  String get state_offline_banner => 'You are offline. Showing saved data.';

  @override
  String get state_forbidden_title => 'You do not have access';

  @override
  String get state_forbidden_body => 'Ask your manager if you need this.';

  @override
  String get state_upgrade_title => 'Please update the app';

  @override
  String get state_upgrade_body =>
      'This version is too old. Update to continue.';

  @override
  String get err_network => 'No internet. Check your connection and try again.';

  @override
  String get err_unknown => 'Something went wrong. Please try again.';

  @override
  String get err_server => 'The server is busy. Please try again in a moment.';

  @override
  String get err_malformed_json => 'The request was not valid.';

  @override
  String get err_invalid_query => 'The request was not valid.';

  @override
  String get err_invalid_sort => 'The request was not valid.';

  @override
  String get err_idempotency_key_required => 'Please try again.';

  @override
  String get err_unauthenticated => 'Please sign in again.';

  @override
  String get err_invalid_credentials => 'Wrong ID or password.';

  @override
  String get err_token_expired => 'Your session ended. Please sign in again.';

  @override
  String get err_refresh_reused => 'Please sign in again.';

  @override
  String get err_device_revoked =>
      'This phone was signed out. Please sign in again.';

  @override
  String get err_otp_invalid => 'Wrong OTP. Check and try again.';

  @override
  String get err_otp_expired => 'OTP has expired. Ask for a new one.';

  @override
  String get err_forbidden => 'You do not have access to this.';

  @override
  String get err_field_not_allowed => 'You cannot change this field.';

  @override
  String get err_account_locked => 'Your account is locked. Contact ATOL.';

  @override
  String get err_vendor_blacklisted => 'This vendor is blocked. Contact ATOL.';

  @override
  String get err_not_found => 'We could not find this.';

  @override
  String get err_version_conflict =>
      'This was changed by someone else. Reload and try again.';

  @override
  String get err_duplicate => 'This already exists.';

  @override
  String get err_idempotency_in_progress => 'Already being sent. Please wait.';

  @override
  String get err_quote_locked => 'This quote can no longer be changed.';

  @override
  String get err_already_acknowledged => 'Already acknowledged.';

  @override
  String get err_link_expired => 'This link has expired.';

  @override
  String get err_link_used => 'This link was already used.';

  @override
  String get err_file_too_large => 'The file is too large.';

  @override
  String get err_file_type_not_allowed => 'This file type is not allowed.';

  @override
  String get err_validation_failed => 'Please correct the highlighted fields.';

  @override
  String get err_quote_deadline_passed => 'Quote time is over.';

  @override
  String get err_requirement_closed => 'This requirement is closed.';

  @override
  String get err_brokers_not_allowed_for_type =>
      'Brokers cannot quote for this vehicle type.';

  @override
  String get err_vehicle_blacklisted => 'This vehicle is blocked.';

  @override
  String get err_driver_blacklisted => 'This driver is blocked.';

  @override
  String get err_missing_vehicle_details => 'Vehicle details are missing.';

  @override
  String get err_invalid_state_transition => 'This cannot be done right now.';

  @override
  String get err_idempotency_key_reused => 'Please try again.';

  @override
  String get err_wa_window_closed => 'The WhatsApp reply window is closed.';

  @override
  String get err_app_upgrade_required => 'Please update the app to continue.';

  @override
  String get err_rate_limited => 'Too many tries. Please wait a little.';

  @override
  String get err_otp_throttled =>
      'Too many OTP requests. Try again in a few minutes.';

  @override
  String get err_internal_error =>
      'The server is busy. Please try again in a moment.';

  @override
  String get err_provider_unavailable =>
      'Service is not available right now. Try later.';

  @override
  String get err_ai_budget_exhausted => 'Smart suggestions are off for now.';

  @override
  String get nav_profile => 'Profile';

  @override
  String get profile_title => 'My profile';

  @override
  String get profile_name => 'Name';

  @override
  String get profile_mobile => 'Mobile number';

  @override
  String get profile_email => 'Email';

  @override
  String get profile_role => 'Role';

  @override
  String get profile_designation => 'Designation';

  @override
  String get profile_employee_code => 'Employee code';

  @override
  String get profile_firm => 'Firm';

  @override
  String get profile_manager => 'Reporting manager';

  @override
  String get profile_backup => 'Backup';

  @override
  String get profile_delegate => 'Delegate';

  @override
  String get profile_delegate_none => 'No delegate right now';

  @override
  String profile_delegate_active(String name, String date) {
    return '$name covers for you until $date';
  }

  @override
  String get profile_branch => 'Branch';

  @override
  String profile_delegate_covering(String name, String date) {
    return 'You cover for $name until $date';
  }

  @override
  String get profile_not_available => 'Not available';

  @override
  String get profile_devices => 'My devices';

  @override
  String get profile_devices_hint => 'See where you are signed in';

  @override
  String profile_app_version(String version) {
    return 'App version $version';
  }

  @override
  String get devices_title => 'My devices';

  @override
  String get devices_this => 'This phone';

  @override
  String get devices_unnamed => 'Unnamed phone';

  @override
  String devices_last_used(String when) {
    return 'Last used $when';
  }

  @override
  String devices_app_version(String version) {
    return 'App $version';
  }

  @override
  String get devices_logout => 'Log out this phone';

  @override
  String devices_logout_title(String name) {
    return 'Log out $name?';
  }

  @override
  String get devices_logout_body =>
      'That phone will be signed out the next time it connects.';

  @override
  String get devices_logout_done => 'Phone logged out';

  @override
  String upgrade_required_version(String min) {
    return 'Needed version: $min';
  }

  @override
  String upgrade_current_version(String version) {
    return 'Your version: $version';
  }

  @override
  String get upgrade_check_again => 'I have updated - check again';

  @override
  String get upgrade_still_old =>
      'Still the old version. Update the app, then try again.';
}
