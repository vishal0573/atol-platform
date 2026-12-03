import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:intl/intl.dart' as intl;

import 'app_localizations_en.dart';
import 'app_localizations_hi.dart';

// ignore_for_file: type=lint

/// Callers can lookup localized strings with an instance of AppLocalizations
/// returned by `AppLocalizations.of(context)`.
///
/// Applications need to include `AppLocalizations.delegate()` in their app's
/// `localizationDelegates` list, and the locales they support in the app's
/// `supportedLocales` list. For example:
///
/// ```dart
/// import 'l10n/app_localizations.dart';
///
/// return MaterialApp(
///   localizationsDelegates: AppLocalizations.localizationsDelegates,
///   supportedLocales: AppLocalizations.supportedLocales,
///   home: MyApplicationHome(),
/// );
/// ```
///
/// ## Update pubspec.yaml
///
/// Please make sure to update your pubspec.yaml to include the following
/// packages:
///
/// ```yaml
/// dependencies:
///   # Internationalization support.
///   flutter_localizations:
///     sdk: flutter
///   intl: any # Use the pinned version from flutter_localizations
///
///   # Rest of dependencies
/// ```
///
/// ## iOS Applications
///
/// iOS applications define key application metadata, including supported
/// locales, in an Info.plist file that is built into the application bundle.
/// To configure the locales supported by your app, you’ll need to edit this
/// file.
///
/// First, open your project’s ios/Runner.xcworkspace Xcode workspace file.
/// Then, in the Project Navigator, open the Info.plist file under the Runner
/// project’s Runner folder.
///
/// Next, select the Information Property List item, select Add Item from the
/// Editor menu, then select Localizations from the pop-up menu.
///
/// Select and expand the newly-created Localizations item then, for each
/// locale your application supports, add a new item and select the locale
/// you wish to add from the pop-up menu in the Value field. This list should
/// be consistent with the languages listed in the AppLocalizations.supportedLocales
/// property.
abstract class AppLocalizations {
  AppLocalizations(String locale)
    : localeName = intl.Intl.canonicalizedLocale(locale.toString());

  final String localeName;

  static AppLocalizations of(BuildContext context) {
    return Localizations.of<AppLocalizations>(context, AppLocalizations)!;
  }

  static const LocalizationsDelegate<AppLocalizations> delegate =
      _AppLocalizationsDelegate();

  /// A list of this localizations delegate along with the default localizations
  /// delegates.
  ///
  /// Returns a list of localizations delegates containing this delegate along with
  /// GlobalMaterialLocalizations.delegate, GlobalCupertinoLocalizations.delegate,
  /// and GlobalWidgetsLocalizations.delegate.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
        delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
      ];

  /// A list of this localizations delegate's supported locales.
  static const List<Locale> supportedLocales = <Locale>[
    Locale('en'),
    Locale('hi'),
  ];

  /// No description provided for @common_retry.
  ///
  /// In en, this message translates to:
  /// **'Try again'**
  String get common_retry;

  /// No description provided for @common_cancel.
  ///
  /// In en, this message translates to:
  /// **'Cancel'**
  String get common_cancel;

  /// No description provided for @common_continue.
  ///
  /// In en, this message translates to:
  /// **'Continue'**
  String get common_continue;

  /// No description provided for @common_logout.
  ///
  /// In en, this message translates to:
  /// **'Log out'**
  String get common_logout;

  /// No description provided for @common_language.
  ///
  /// In en, this message translates to:
  /// **'Language'**
  String get common_language;

  /// No description provided for @common_demo_data.
  ///
  /// In en, this message translates to:
  /// **'Demo data - not real'**
  String get common_demo_data;

  /// No description provided for @common_loading.
  ///
  /// In en, this message translates to:
  /// **'Loading'**
  String get common_loading;

  /// No description provided for @lang_english.
  ///
  /// In en, this message translates to:
  /// **'English'**
  String get lang_english;

  /// No description provided for @lang_hindi.
  ///
  /// In en, this message translates to:
  /// **'हिन्दी'**
  String get lang_hindi;

  /// No description provided for @auth_partner_title.
  ///
  /// In en, this message translates to:
  /// **'Sign in with your mobile number'**
  String get auth_partner_title;

  /// No description provided for @auth_partner_subtitle.
  ///
  /// In en, this message translates to:
  /// **'We will send a 6-digit OTP'**
  String get auth_partner_subtitle;

  /// No description provided for @auth_mobile_label.
  ///
  /// In en, this message translates to:
  /// **'Mobile number'**
  String get auth_mobile_label;

  /// No description provided for @auth_mobile_required.
  ///
  /// In en, this message translates to:
  /// **'Enter your mobile number'**
  String get auth_mobile_required;

  /// No description provided for @auth_mobile_invalid.
  ///
  /// In en, this message translates to:
  /// **'Enter a valid 10-digit mobile number'**
  String get auth_mobile_invalid;

  /// No description provided for @auth_send_otp.
  ///
  /// In en, this message translates to:
  /// **'Send OTP'**
  String get auth_send_otp;

  /// No description provided for @auth_otp_title.
  ///
  /// In en, this message translates to:
  /// **'Enter OTP'**
  String get auth_otp_title;

  /// No description provided for @auth_otp_sent_to.
  ///
  /// In en, this message translates to:
  /// **'We sent a 6-digit OTP to +91 {mobile}'**
  String auth_otp_sent_to(String mobile);

  /// No description provided for @auth_otp_incomplete.
  ///
  /// In en, this message translates to:
  /// **'Enter all 6 digits'**
  String get auth_otp_incomplete;

  /// No description provided for @auth_otp_verify.
  ///
  /// In en, this message translates to:
  /// **'Verify'**
  String get auth_otp_verify;

  /// No description provided for @auth_otp_resend.
  ///
  /// In en, this message translates to:
  /// **'Resend OTP'**
  String get auth_otp_resend;

  /// No description provided for @auth_otp_resend_in.
  ///
  /// In en, this message translates to:
  /// **'Resend OTP in {seconds} s'**
  String auth_otp_resend_in(int seconds);

  /// No description provided for @auth_otp_change_number.
  ///
  /// In en, this message translates to:
  /// **'Change number'**
  String get auth_otp_change_number;

  /// No description provided for @auth_staff_title.
  ///
  /// In en, this message translates to:
  /// **'Sign in'**
  String get auth_staff_title;

  /// No description provided for @auth_staff_subtitle.
  ///
  /// In en, this message translates to:
  /// **'Use your ATOL email or mobile number'**
  String get auth_staff_subtitle;

  /// No description provided for @auth_identifier_label.
  ///
  /// In en, this message translates to:
  /// **'Email or mobile number'**
  String get auth_identifier_label;

  /// No description provided for @auth_identifier_required.
  ///
  /// In en, this message translates to:
  /// **'Enter your email or mobile number'**
  String get auth_identifier_required;

  /// No description provided for @auth_password_label.
  ///
  /// In en, this message translates to:
  /// **'Password'**
  String get auth_password_label;

  /// No description provided for @auth_password_required.
  ///
  /// In en, this message translates to:
  /// **'Enter your password'**
  String get auth_password_required;

  /// No description provided for @auth_password_show.
  ///
  /// In en, this message translates to:
  /// **'Show password'**
  String get auth_password_show;

  /// No description provided for @auth_password_hide.
  ///
  /// In en, this message translates to:
  /// **'Hide password'**
  String get auth_password_hide;

  /// No description provided for @auth_sign_in.
  ///
  /// In en, this message translates to:
  /// **'Sign in'**
  String get auth_sign_in;

  /// No description provided for @home_greeting.
  ///
  /// In en, this message translates to:
  /// **'Hello, {name}'**
  String home_greeting(String name);

  /// No description provided for @home_requirements_title.
  ///
  /// In en, this message translates to:
  /// **'My requirements'**
  String get home_requirements_title;

  /// No description provided for @home_demo_banner.
  ///
  /// In en, this message translates to:
  /// **'Demo data for preview. Real requirements will appear here in a later release.'**
  String get home_demo_banner;

  /// No description provided for @home_empty_title.
  ///
  /// In en, this message translates to:
  /// **'No requirements yet'**
  String get home_empty_title;

  /// No description provided for @home_empty_body.
  ///
  /// In en, this message translates to:
  /// **'New requirements will show up here.'**
  String get home_empty_body;

  /// No description provided for @home_demo_route.
  ///
  /// In en, this message translates to:
  /// **'{from} to {to}'**
  String home_demo_route(String from, String to);

  /// No description provided for @home_demo_rate.
  ///
  /// In en, this message translates to:
  /// **'Rate {rate}'**
  String home_demo_rate(String rate);

  /// No description provided for @home_demo_due.
  ///
  /// In en, this message translates to:
  /// **'Quote by {date}'**
  String home_demo_due(String date);

  /// No description provided for @home_demo_show_error.
  ///
  /// In en, this message translates to:
  /// **'Show error state'**
  String get home_demo_show_error;

  /// No description provided for @outbox_not_sent.
  ///
  /// In en, this message translates to:
  /// **'Not sent - will send when online'**
  String get outbox_not_sent;

  /// No description provided for @outbox_failed.
  ///
  /// In en, this message translates to:
  /// **'Could not send - tap to retry'**
  String get outbox_failed;

  /// No description provided for @outbox_pending_count.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 item waiting to send} other{{count} items waiting to send}}'**
  String outbox_pending_count(int count);

  /// No description provided for @state_empty_title.
  ///
  /// In en, this message translates to:
  /// **'Nothing here yet'**
  String get state_empty_title;

  /// No description provided for @state_error_title.
  ///
  /// In en, this message translates to:
  /// **'Something went wrong'**
  String get state_error_title;

  /// No description provided for @state_offline_banner.
  ///
  /// In en, this message translates to:
  /// **'You are offline. Showing saved data.'**
  String get state_offline_banner;

  /// No description provided for @state_forbidden_title.
  ///
  /// In en, this message translates to:
  /// **'You do not have access'**
  String get state_forbidden_title;

  /// No description provided for @state_forbidden_body.
  ///
  /// In en, this message translates to:
  /// **'Ask your manager if you need this.'**
  String get state_forbidden_body;

  /// No description provided for @state_upgrade_title.
  ///
  /// In en, this message translates to:
  /// **'Please update the app'**
  String get state_upgrade_title;

  /// No description provided for @state_upgrade_body.
  ///
  /// In en, this message translates to:
  /// **'This version is too old. Update to continue.'**
  String get state_upgrade_body;

  /// No description provided for @err_network.
  ///
  /// In en, this message translates to:
  /// **'No internet. Check your connection and try again.'**
  String get err_network;

  /// No description provided for @err_unknown.
  ///
  /// In en, this message translates to:
  /// **'Something went wrong. Please try again.'**
  String get err_unknown;

  /// No description provided for @err_server.
  ///
  /// In en, this message translates to:
  /// **'The server is busy. Please try again in a moment.'**
  String get err_server;

  /// No description provided for @err_malformed_json.
  ///
  /// In en, this message translates to:
  /// **'The request was not valid.'**
  String get err_malformed_json;

  /// No description provided for @err_invalid_query.
  ///
  /// In en, this message translates to:
  /// **'The request was not valid.'**
  String get err_invalid_query;

  /// No description provided for @err_invalid_sort.
  ///
  /// In en, this message translates to:
  /// **'The request was not valid.'**
  String get err_invalid_sort;

  /// No description provided for @err_idempotency_key_required.
  ///
  /// In en, this message translates to:
  /// **'Please try again.'**
  String get err_idempotency_key_required;

  /// No description provided for @err_unauthenticated.
  ///
  /// In en, this message translates to:
  /// **'Please sign in again.'**
  String get err_unauthenticated;

  /// No description provided for @err_invalid_credentials.
  ///
  /// In en, this message translates to:
  /// **'Wrong ID or password.'**
  String get err_invalid_credentials;

  /// No description provided for @err_token_expired.
  ///
  /// In en, this message translates to:
  /// **'Your session ended. Please sign in again.'**
  String get err_token_expired;

  /// No description provided for @err_refresh_reused.
  ///
  /// In en, this message translates to:
  /// **'Please sign in again.'**
  String get err_refresh_reused;

  /// No description provided for @err_device_revoked.
  ///
  /// In en, this message translates to:
  /// **'This phone was signed out. Please sign in again.'**
  String get err_device_revoked;

  /// No description provided for @err_otp_invalid.
  ///
  /// In en, this message translates to:
  /// **'Wrong OTP. Check and try again.'**
  String get err_otp_invalid;

  /// No description provided for @err_otp_expired.
  ///
  /// In en, this message translates to:
  /// **'OTP has expired. Ask for a new one.'**
  String get err_otp_expired;

  /// No description provided for @err_forbidden.
  ///
  /// In en, this message translates to:
  /// **'You do not have access to this.'**
  String get err_forbidden;

  /// No description provided for @err_field_not_allowed.
  ///
  /// In en, this message translates to:
  /// **'You cannot change this field.'**
  String get err_field_not_allowed;

  /// No description provided for @err_account_locked.
  ///
  /// In en, this message translates to:
  /// **'Your account is locked. Contact ATOL.'**
  String get err_account_locked;

  /// No description provided for @err_vendor_blacklisted.
  ///
  /// In en, this message translates to:
  /// **'This vendor is blocked. Contact ATOL.'**
  String get err_vendor_blacklisted;

  /// No description provided for @err_not_found.
  ///
  /// In en, this message translates to:
  /// **'We could not find this.'**
  String get err_not_found;

  /// No description provided for @err_version_conflict.
  ///
  /// In en, this message translates to:
  /// **'This was changed by someone else. Reload and try again.'**
  String get err_version_conflict;

  /// No description provided for @err_duplicate.
  ///
  /// In en, this message translates to:
  /// **'This already exists.'**
  String get err_duplicate;

  /// No description provided for @err_idempotency_in_progress.
  ///
  /// In en, this message translates to:
  /// **'Already being sent. Please wait.'**
  String get err_idempotency_in_progress;

  /// No description provided for @err_quote_locked.
  ///
  /// In en, this message translates to:
  /// **'This quote can no longer be changed.'**
  String get err_quote_locked;

  /// No description provided for @err_already_acknowledged.
  ///
  /// In en, this message translates to:
  /// **'Already acknowledged.'**
  String get err_already_acknowledged;

  /// No description provided for @err_link_expired.
  ///
  /// In en, this message translates to:
  /// **'This link has expired.'**
  String get err_link_expired;

  /// No description provided for @err_link_used.
  ///
  /// In en, this message translates to:
  /// **'This link was already used.'**
  String get err_link_used;

  /// No description provided for @err_file_too_large.
  ///
  /// In en, this message translates to:
  /// **'The file is too large.'**
  String get err_file_too_large;

  /// No description provided for @err_file_type_not_allowed.
  ///
  /// In en, this message translates to:
  /// **'This file type is not allowed.'**
  String get err_file_type_not_allowed;

  /// No description provided for @err_validation_failed.
  ///
  /// In en, this message translates to:
  /// **'Please correct the highlighted fields.'**
  String get err_validation_failed;

  /// No description provided for @err_quote_deadline_passed.
  ///
  /// In en, this message translates to:
  /// **'Quote time is over.'**
  String get err_quote_deadline_passed;

  /// No description provided for @err_requirement_closed.
  ///
  /// In en, this message translates to:
  /// **'This requirement is closed.'**
  String get err_requirement_closed;

  /// No description provided for @err_brokers_not_allowed_for_type.
  ///
  /// In en, this message translates to:
  /// **'Brokers cannot quote for this vehicle type.'**
  String get err_brokers_not_allowed_for_type;

  /// No description provided for @err_vehicle_blacklisted.
  ///
  /// In en, this message translates to:
  /// **'This vehicle is blocked.'**
  String get err_vehicle_blacklisted;

  /// No description provided for @err_driver_blacklisted.
  ///
  /// In en, this message translates to:
  /// **'This driver is blocked.'**
  String get err_driver_blacklisted;

  /// No description provided for @err_missing_vehicle_details.
  ///
  /// In en, this message translates to:
  /// **'Vehicle details are missing.'**
  String get err_missing_vehicle_details;

  /// No description provided for @err_invalid_state_transition.
  ///
  /// In en, this message translates to:
  /// **'This cannot be done right now.'**
  String get err_invalid_state_transition;

  /// No description provided for @err_idempotency_key_reused.
  ///
  /// In en, this message translates to:
  /// **'Please try again.'**
  String get err_idempotency_key_reused;

  /// No description provided for @err_wa_window_closed.
  ///
  /// In en, this message translates to:
  /// **'The WhatsApp reply window is closed.'**
  String get err_wa_window_closed;

  /// No description provided for @err_app_upgrade_required.
  ///
  /// In en, this message translates to:
  /// **'Please update the app to continue.'**
  String get err_app_upgrade_required;

  /// No description provided for @err_rate_limited.
  ///
  /// In en, this message translates to:
  /// **'Too many tries. Please wait a little.'**
  String get err_rate_limited;

  /// No description provided for @err_otp_throttled.
  ///
  /// In en, this message translates to:
  /// **'Too many OTP requests. Try again in a few minutes.'**
  String get err_otp_throttled;

  /// No description provided for @err_internal_error.
  ///
  /// In en, this message translates to:
  /// **'The server is busy. Please try again in a moment.'**
  String get err_internal_error;

  /// No description provided for @err_provider_unavailable.
  ///
  /// In en, this message translates to:
  /// **'Service is not available right now. Try later.'**
  String get err_provider_unavailable;

  /// No description provided for @err_ai_budget_exhausted.
  ///
  /// In en, this message translates to:
  /// **'Smart suggestions are off for now.'**
  String get err_ai_budget_exhausted;

  /// No description provided for @nav_profile.
  ///
  /// In en, this message translates to:
  /// **'Profile'**
  String get nav_profile;

  /// No description provided for @profile_title.
  ///
  /// In en, this message translates to:
  /// **'My profile'**
  String get profile_title;

  /// No description provided for @profile_name.
  ///
  /// In en, this message translates to:
  /// **'Name'**
  String get profile_name;

  /// No description provided for @profile_mobile.
  ///
  /// In en, this message translates to:
  /// **'Mobile number'**
  String get profile_mobile;

  /// No description provided for @profile_email.
  ///
  /// In en, this message translates to:
  /// **'Email'**
  String get profile_email;

  /// No description provided for @profile_role.
  ///
  /// In en, this message translates to:
  /// **'Role'**
  String get profile_role;

  /// No description provided for @profile_designation.
  ///
  /// In en, this message translates to:
  /// **'Designation'**
  String get profile_designation;

  /// No description provided for @profile_employee_code.
  ///
  /// In en, this message translates to:
  /// **'Employee code'**
  String get profile_employee_code;

  /// No description provided for @profile_firm.
  ///
  /// In en, this message translates to:
  /// **'Firm'**
  String get profile_firm;

  /// No description provided for @profile_manager.
  ///
  /// In en, this message translates to:
  /// **'Reporting manager'**
  String get profile_manager;

  /// No description provided for @profile_backup.
  ///
  /// In en, this message translates to:
  /// **'Backup'**
  String get profile_backup;

  /// No description provided for @profile_delegate.
  ///
  /// In en, this message translates to:
  /// **'Delegate'**
  String get profile_delegate;

  /// No description provided for @profile_delegate_none.
  ///
  /// In en, this message translates to:
  /// **'No delegate right now'**
  String get profile_delegate_none;

  /// No description provided for @profile_delegate_active.
  ///
  /// In en, this message translates to:
  /// **'{name} covers for you until {date}'**
  String profile_delegate_active(String name, String date);

  /// No description provided for @profile_branch.
  ///
  /// In en, this message translates to:
  /// **'Branch'**
  String get profile_branch;

  /// No description provided for @profile_delegate_covering.
  ///
  /// In en, this message translates to:
  /// **'You cover for {name} until {date}'**
  String profile_delegate_covering(String name, String date);

  /// No description provided for @profile_not_available.
  ///
  /// In en, this message translates to:
  /// **'Not available'**
  String get profile_not_available;

  /// No description provided for @profile_devices.
  ///
  /// In en, this message translates to:
  /// **'My devices'**
  String get profile_devices;

  /// No description provided for @profile_devices_hint.
  ///
  /// In en, this message translates to:
  /// **'See where you are signed in'**
  String get profile_devices_hint;

  /// No description provided for @profile_app_version.
  ///
  /// In en, this message translates to:
  /// **'App version {version}'**
  String profile_app_version(String version);

  /// No description provided for @devices_title.
  ///
  /// In en, this message translates to:
  /// **'My devices'**
  String get devices_title;

  /// No description provided for @devices_this.
  ///
  /// In en, this message translates to:
  /// **'This phone'**
  String get devices_this;

  /// No description provided for @devices_unnamed.
  ///
  /// In en, this message translates to:
  /// **'Unnamed phone'**
  String get devices_unnamed;

  /// No description provided for @devices_last_used.
  ///
  /// In en, this message translates to:
  /// **'Last used {when}'**
  String devices_last_used(String when);

  /// No description provided for @devices_app_version.
  ///
  /// In en, this message translates to:
  /// **'App {version}'**
  String devices_app_version(String version);

  /// No description provided for @devices_logout.
  ///
  /// In en, this message translates to:
  /// **'Log out this phone'**
  String get devices_logout;

  /// No description provided for @devices_logout_title.
  ///
  /// In en, this message translates to:
  /// **'Log out {name}?'**
  String devices_logout_title(String name);

  /// No description provided for @devices_logout_body.
  ///
  /// In en, this message translates to:
  /// **'That phone will be signed out the next time it connects.'**
  String get devices_logout_body;

  /// No description provided for @devices_logout_done.
  ///
  /// In en, this message translates to:
  /// **'Phone logged out'**
  String get devices_logout_done;

  /// No description provided for @upgrade_required_version.
  ///
  /// In en, this message translates to:
  /// **'Needed version: {min}'**
  String upgrade_required_version(String min);

  /// No description provided for @upgrade_current_version.
  ///
  /// In en, this message translates to:
  /// **'Your version: {version}'**
  String upgrade_current_version(String version);

  /// No description provided for @upgrade_check_again.
  ///
  /// In en, this message translates to:
  /// **'I have updated - check again'**
  String get upgrade_check_again;

  /// No description provided for @upgrade_still_old.
  ///
  /// In en, this message translates to:
  /// **'Still the old version. Update the app, then try again.'**
  String get upgrade_still_old;
}

class _AppLocalizationsDelegate
    extends LocalizationsDelegate<AppLocalizations> {
  const _AppLocalizationsDelegate();

  @override
  Future<AppLocalizations> load(Locale locale) {
    return SynchronousFuture<AppLocalizations>(lookupAppLocalizations(locale));
  }

  @override
  bool isSupported(Locale locale) =>
      <String>['en', 'hi'].contains(locale.languageCode);

  @override
  bool shouldReload(_AppLocalizationsDelegate old) => false;
}

AppLocalizations lookupAppLocalizations(Locale locale) {
  // Lookup logic when only language code is specified.
  switch (locale.languageCode) {
    case 'en':
      return AppLocalizationsEn();
    case 'hi':
      return AppLocalizationsHi();
  }

  throw FlutterError(
    'AppLocalizations.delegate failed to load unsupported locale "$locale". This is likely '
    'an issue with the localizations generation tool. Please file an issue '
    'on GitHub with a reproducible sample app and the gen-l10n configuration '
    'that was used.',
  );
}
