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

  /// No description provided for @err_self_approval_forbidden.
  ///
  /// In en, this message translates to:
  /// **'You cannot approve your own request.'**
  String get err_self_approval_forbidden;

  /// No description provided for @err_approver_not_eligible.
  ///
  /// In en, this message translates to:
  /// **'Your level cannot approve this.'**
  String get err_approver_not_eligible;

  /// No description provided for @err_blacklist_entry_open.
  ///
  /// In en, this message translates to:
  /// **'Already blocked or request is open.'**
  String get err_blacklist_entry_open;

  /// No description provided for @err_escalation_limit_reached.
  ///
  /// In en, this message translates to:
  /// **'Too many escalations. Try later.'**
  String get err_escalation_limit_reached;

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

  /// No description provided for @err_webhook_signature_invalid.
  ///
  /// In en, this message translates to:
  /// **'The webhook signature is not valid.'**
  String get err_webhook_signature_invalid;

  /// No description provided for @err_template_not_approved.
  ///
  /// In en, this message translates to:
  /// **'This WhatsApp template is not approved yet.'**
  String get err_template_not_approved;

  /// No description provided for @err_template_variable_missing.
  ///
  /// In en, this message translates to:
  /// **'A value required by the template is missing.'**
  String get err_template_variable_missing;

  /// No description provided for @err_wa_no_consent.
  ///
  /// In en, this message translates to:
  /// **'This contact has not agreed to receive WhatsApp messages.'**
  String get err_wa_no_consent;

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

  /// No description provided for @state_last_updated.
  ///
  /// In en, this message translates to:
  /// **'Saved data. Last updated {time}'**
  String state_last_updated(String time);

  /// No description provided for @state_partial_failed.
  ///
  /// In en, this message translates to:
  /// **'Some items could not load. Pull down to refresh.'**
  String get state_partial_failed;

  /// No description provided for @outbox_saved_will_send.
  ///
  /// In en, this message translates to:
  /// **'Saved. It will be sent when you are online.'**
  String get outbox_saved_will_send;

  /// No description provided for @unit_vehicles.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 vehicle} other{{count} vehicles}}'**
  String unit_vehicles(int count);

  /// No description provided for @priority_urgent.
  ///
  /// In en, this message translates to:
  /// **'Urgent'**
  String get priority_urgent;

  /// No description provided for @priority_critical.
  ///
  /// In en, this message translates to:
  /// **'Critical'**
  String get priority_critical;

  /// No description provided for @req_list_title.
  ///
  /// In en, this message translates to:
  /// **'Requirements for you'**
  String get req_list_title;

  /// No description provided for @req_empty_title.
  ///
  /// In en, this message translates to:
  /// **'No requirements right now'**
  String get req_empty_title;

  /// No description provided for @req_empty_body.
  ///
  /// In en, this message translates to:
  /// **'New requirements will show here.'**
  String get req_empty_body;

  /// No description provided for @req_new.
  ///
  /// In en, this message translates to:
  /// **'New'**
  String get req_new;

  /// No description provided for @req_route.
  ///
  /// In en, this message translates to:
  /// **'{from} to {to}'**
  String req_route(String from, String to);

  /// No description provided for @req_more_lines.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{+1 more route} other{+{count} more routes}}'**
  String req_more_lines(int count);

  /// No description provided for @req_vehicles_of_type.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 vehicle, {type}} other{{count} vehicles, {type}}}'**
  String req_vehicles_of_type(int count, String type);

  /// No description provided for @req_loading_on.
  ///
  /// In en, this message translates to:
  /// **'Loading: {when}'**
  String req_loading_on(String when);

  /// No description provided for @req_quote_by.
  ///
  /// In en, this message translates to:
  /// **'Quote by {when}'**
  String req_quote_by(String when);

  /// No description provided for @req_detail_title.
  ///
  /// In en, this message translates to:
  /// **'Requirement'**
  String get req_detail_title;

  /// No description provided for @req_quote_deadline.
  ///
  /// In en, this message translates to:
  /// **'Quote deadline'**
  String get req_quote_deadline;

  /// No description provided for @req_loading_point.
  ///
  /// In en, this message translates to:
  /// **'Loading point'**
  String get req_loading_point;

  /// No description provided for @req_unloading_point.
  ///
  /// In en, this message translates to:
  /// **'Unloading point'**
  String get req_unloading_point;

  /// No description provided for @req_remarks.
  ///
  /// In en, this message translates to:
  /// **'Remarks'**
  String get req_remarks;

  /// No description provided for @req_my_vehicles.
  ///
  /// In en, this message translates to:
  /// **'Your vehicles'**
  String get req_my_vehicles;

  /// No description provided for @req_no_allocation.
  ///
  /// In en, this message translates to:
  /// **'No vehicle has been given to you on this requirement yet.'**
  String get req_no_allocation;

  /// No description provided for @req_line_no.
  ///
  /// In en, this message translates to:
  /// **'Route {n}'**
  String req_line_no(int n);

  /// No description provided for @req_weight_tonnes.
  ///
  /// In en, this message translates to:
  /// **'Weight: {weight} MT'**
  String req_weight_tonnes(String weight);

  /// No description provided for @req_vehicle_no.
  ///
  /// In en, this message translates to:
  /// **'Vehicle {n}'**
  String req_vehicle_no(int n);

  /// No description provided for @req_my_rate.
  ///
  /// In en, this message translates to:
  /// **'Your agreed rate'**
  String get req_my_rate;

  /// No description provided for @req_vehicle_number.
  ///
  /// In en, this message translates to:
  /// **'Vehicle number'**
  String get req_vehicle_number;

  /// No description provided for @req_driver.
  ///
  /// In en, this message translates to:
  /// **'Driver'**
  String get req_driver;

  /// No description provided for @req_reporting_time.
  ///
  /// In en, this message translates to:
  /// **'Reporting time'**
  String get req_reporting_time;

  /// No description provided for @req_details_needed.
  ///
  /// In en, this message translates to:
  /// **'Send the vehicle number and driver details.'**
  String get req_details_needed;

  /// No description provided for @req_add_vehicle.
  ///
  /// In en, this message translates to:
  /// **'Add vehicle and driver'**
  String get req_add_vehicle;

  /// No description provided for @req_decline.
  ///
  /// In en, this message translates to:
  /// **'We cannot give this vehicle'**
  String get req_decline;

  /// No description provided for @req_decline_title.
  ///
  /// In en, this message translates to:
  /// **'Decline this vehicle?'**
  String get req_decline_title;

  /// No description provided for @req_decline_body.
  ///
  /// In en, this message translates to:
  /// **'ATOL will ask someone else for this vehicle.'**
  String get req_decline_body;

  /// No description provided for @req_decline_confirm.
  ///
  /// In en, this message translates to:
  /// **'Yes, decline'**
  String get req_decline_confirm;

  /// No description provided for @req_decline_done.
  ///
  /// In en, this message translates to:
  /// **'Declined'**
  String get req_decline_done;

  /// No description provided for @req_decline_queued.
  ///
  /// In en, this message translates to:
  /// **'Decline will be sent when you are online.'**
  String get req_decline_queued;

  /// No description provided for @req_vehicle_saved.
  ///
  /// In en, this message translates to:
  /// **'Vehicle details sent'**
  String get req_vehicle_saved;

  /// No description provided for @req_vehicle_number_required.
  ///
  /// In en, this message translates to:
  /// **'Enter the vehicle number'**
  String get req_vehicle_number_required;

  /// No description provided for @req_vehicle_number_invalid.
  ///
  /// In en, this message translates to:
  /// **'Enter a valid number, for example MH04AB1234'**
  String get req_vehicle_number_invalid;

  /// No description provided for @req_driver_name.
  ///
  /// In en, this message translates to:
  /// **'Driver name'**
  String get req_driver_name;

  /// No description provided for @req_driver_name_required.
  ///
  /// In en, this message translates to:
  /// **'Enter the driver name'**
  String get req_driver_name_required;

  /// No description provided for @req_driver_mobile.
  ///
  /// In en, this message translates to:
  /// **'Driver mobile number'**
  String get req_driver_mobile;

  /// No description provided for @req_send_details.
  ///
  /// In en, this message translates to:
  /// **'Send details'**
  String get req_send_details;

  /// No description provided for @team_requirements_title.
  ///
  /// In en, this message translates to:
  /// **'My requirements'**
  String get team_requirements_title;

  /// No description provided for @team_enquiries_title.
  ///
  /// In en, this message translates to:
  /// **'Enquiries'**
  String get team_enquiries_title;

  /// No description provided for @team_kind_enquiry.
  ///
  /// In en, this message translates to:
  /// **'Enquiry'**
  String get team_kind_enquiry;

  /// No description provided for @team_kind_placement.
  ///
  /// In en, this message translates to:
  /// **'Placement'**
  String get team_kind_placement;

  /// No description provided for @team_empty_title.
  ///
  /// In en, this message translates to:
  /// **'No requirements yet'**
  String get team_empty_title;

  /// No description provided for @team_empty_body.
  ///
  /// In en, this message translates to:
  /// **'Enquiries and placements of your branch will show here.'**
  String get team_empty_body;

  /// No description provided for @fleet_title.
  ///
  /// In en, this message translates to:
  /// **'Own fleet'**
  String get fleet_title;

  /// No description provided for @fleet_set_available.
  ///
  /// In en, this message translates to:
  /// **'Mark available'**
  String get fleet_set_available;

  /// No description provided for @fleet_set_on_trip.
  ///
  /// In en, this message translates to:
  /// **'Mark on trip'**
  String get fleet_set_on_trip;

  /// No description provided for @fleet_set_maintenance.
  ///
  /// In en, this message translates to:
  /// **'Mark maintenance'**
  String get fleet_set_maintenance;

  /// No description provided for @fleet_stale.
  ///
  /// In en, this message translates to:
  /// **'Not updated for a while. Please check.'**
  String get fleet_stale;

  /// No description provided for @fleet_saved.
  ///
  /// In en, this message translates to:
  /// **'Status saved'**
  String get fleet_saved;

  /// No description provided for @fleet_empty_title.
  ///
  /// In en, this message translates to:
  /// **'No own vehicles'**
  String get fleet_empty_title;

  /// No description provided for @fleet_empty_body.
  ///
  /// In en, this message translates to:
  /// **'Vehicles of your branch will show here.'**
  String get fleet_empty_body;

  /// No description provided for @enq_new_button.
  ///
  /// In en, this message translates to:
  /// **'New enquiry'**
  String get enq_new_button;

  /// No description provided for @enq_new_title.
  ///
  /// In en, this message translates to:
  /// **'Post an enquiry'**
  String get enq_new_title;

  /// No description provided for @enq_client.
  ///
  /// In en, this message translates to:
  /// **'Client'**
  String get enq_client;

  /// No description provided for @enq_from.
  ///
  /// In en, this message translates to:
  /// **'From'**
  String get enq_from;

  /// No description provided for @enq_to.
  ///
  /// In en, this message translates to:
  /// **'To'**
  String get enq_to;

  /// No description provided for @enq_vehicle_type.
  ///
  /// In en, this message translates to:
  /// **'Vehicle type'**
  String get enq_vehicle_type;

  /// No description provided for @enq_vehicles_count.
  ///
  /// In en, this message translates to:
  /// **'Number of vehicles'**
  String get enq_vehicles_count;

  /// No description provided for @enq_fewer.
  ///
  /// In en, this message translates to:
  /// **'One less'**
  String get enq_fewer;

  /// No description provided for @enq_more.
  ///
  /// In en, this message translates to:
  /// **'One more'**
  String get enq_more;

  /// No description provided for @enq_loading_time.
  ///
  /// In en, this message translates to:
  /// **'Loading date and time'**
  String get enq_loading_time;

  /// No description provided for @enq_remarks.
  ///
  /// In en, this message translates to:
  /// **'Remarks (optional)'**
  String get enq_remarks;

  /// No description provided for @enq_required.
  ///
  /// In en, this message translates to:
  /// **'Please choose this'**
  String get enq_required;

  /// No description provided for @enq_location_hint.
  ///
  /// In en, this message translates to:
  /// **'City name, old name or PIN'**
  String get enq_location_hint;

  /// No description provided for @enq_pin_helper.
  ///
  /// In en, this message translates to:
  /// **'Know the PIN? Type it to fill the From city.'**
  String get enq_pin_helper;

  /// No description provided for @enq_pin_no_location.
  ///
  /// In en, this message translates to:
  /// **'This PIN has no matching city in the list. Choose From yourself.'**
  String get enq_pin_no_location;

  /// No description provided for @enq_post_button.
  ///
  /// In en, this message translates to:
  /// **'Post enquiry'**
  String get enq_post_button;

  /// No description provided for @enq_post_now.
  ///
  /// In en, this message translates to:
  /// **'Post now'**
  String get enq_post_now;

  /// No description provided for @enq_saved_not_posted.
  ///
  /// In en, this message translates to:
  /// **'The enquiry is saved but not posted yet. Tap Post now.'**
  String get enq_saved_not_posted;

  /// No description provided for @enq_duplicate_title.
  ///
  /// In en, this message translates to:
  /// **'Similar enquiry exists'**
  String get enq_duplicate_title;

  /// No description provided for @enq_duplicate_body.
  ///
  /// In en, this message translates to:
  /// **'A similar enquiry was posted recently. Post this one too?'**
  String get enq_duplicate_body;

  /// No description provided for @enq_duplicate_body_numbers.
  ///
  /// In en, this message translates to:
  /// **'A similar enquiry was posted recently: {numbers}. Post this one too?'**
  String enq_duplicate_body_numbers(String numbers);

  /// No description provided for @enq_no_vendor_body.
  ///
  /// In en, this message translates to:
  /// **'No vendor matches this route. It will go to branches only.'**
  String get enq_no_vendor_body;

  /// No description provided for @enq_confirm_title.
  ///
  /// In en, this message translates to:
  /// **'Please confirm'**
  String get enq_confirm_title;

  /// No description provided for @enq_post_anyway.
  ///
  /// In en, this message translates to:
  /// **'Yes, post'**
  String get enq_post_anyway;

  /// No description provided for @enq_posted_title.
  ///
  /// In en, this message translates to:
  /// **'Enquiry posted'**
  String get enq_posted_title;

  /// No description provided for @enq_done.
  ///
  /// In en, this message translates to:
  /// **'Done'**
  String get enq_done;

  /// No description provided for @enq_post_another.
  ///
  /// In en, this message translates to:
  /// **'Post another'**
  String get enq_post_another;

  /// No description provided for @picker_search.
  ///
  /// In en, this message translates to:
  /// **'Search'**
  String get picker_search;

  /// No description provided for @picker_no_results.
  ///
  /// In en, this message translates to:
  /// **'Nothing found'**
  String get picker_no_results;

  /// No description provided for @picker_no_results_body.
  ///
  /// In en, this message translates to:
  /// **'Try another spelling.'**
  String get picker_no_results_body;

  /// No description provided for @pin_label.
  ///
  /// In en, this message translates to:
  /// **'PIN code'**
  String get pin_label;

  /// No description provided for @pin_found.
  ///
  /// In en, this message translates to:
  /// **'{city}, {district}, {state}'**
  String pin_found(String city, String district, String state);

  /// No description provided for @pin_offline_unknown.
  ///
  /// In en, this message translates to:
  /// **'No internet and this PIN is not saved on the phone yet.'**
  String get pin_offline_unknown;

  /// No description provided for @push_title.
  ///
  /// In en, this message translates to:
  /// **'Notifications'**
  String get push_title;

  /// No description provided for @push_headline.
  ///
  /// In en, this message translates to:
  /// **'Get new requirements on time'**
  String get push_headline;

  /// No description provided for @push_body.
  ///
  /// In en, this message translates to:
  /// **'Allow notifications so ATOL can tell you about new requirements and deadlines. You can change this any time in the phone settings.'**
  String get push_body;

  /// No description provided for @push_point_new.
  ///
  /// In en, this message translates to:
  /// **'A new requirement for you'**
  String get push_point_new;

  /// No description provided for @push_point_deadline.
  ///
  /// In en, this message translates to:
  /// **'Quote time is about to end'**
  String get push_point_deadline;

  /// No description provided for @push_point_quiet.
  ///
  /// In en, this message translates to:
  /// **'No spam. Only what needs your action.'**
  String get push_point_quiet;

  /// No description provided for @push_allow.
  ///
  /// In en, this message translates to:
  /// **'Allow notifications'**
  String get push_allow;

  /// No description provided for @push_not_now.
  ///
  /// In en, this message translates to:
  /// **'Not now'**
  String get push_not_now;

  /// No description provided for @err_confirmation_required.
  ///
  /// In en, this message translates to:
  /// **'Please confirm to continue.'**
  String get err_confirmation_required;

  /// No description provided for @err_pin_not_found.
  ///
  /// In en, this message translates to:
  /// **'This PIN was not found.'**
  String get err_pin_not_found;

  /// No description provided for @err_invalid_pin.
  ///
  /// In en, this message translates to:
  /// **'Enter a 6-digit PIN code.'**
  String get err_invalid_pin;

  /// No description provided for @err_qty_exceeds_remaining.
  ///
  /// In en, this message translates to:
  /// **'Not enough vehicles are left on this line.'**
  String get err_qty_exceeds_remaining;

  /// No description provided for @err_qty_exceeds_required.
  ///
  /// In en, this message translates to:
  /// **'You asked for more vehicles than needed.'**
  String get err_qty_exceeds_required;

  /// No description provided for @err_vendor_not_recipient.
  ///
  /// In en, this message translates to:
  /// **'This vendor was not sent the requirement.'**
  String get err_vendor_not_recipient;

  /// No description provided for @err_not_own_fleet.
  ///
  /// In en, this message translates to:
  /// **'This vehicle is not in your own fleet.'**
  String get err_not_own_fleet;

  /// No description provided for @err_invalid_date_range.
  ///
  /// In en, this message translates to:
  /// **'The end must be after the start.'**
  String get err_invalid_date_range;

  /// No description provided for @err_invalid_mobile.
  ///
  /// In en, this message translates to:
  /// **'Enter a valid 10-digit mobile number.'**
  String get err_invalid_mobile;

  /// No description provided for @err_invalid_reg_no.
  ///
  /// In en, this message translates to:
  /// **'Enter a valid vehicle number, for example MH04AB1234.'**
  String get err_invalid_reg_no;

  /// No description provided for @err_loading_time_passed.
  ///
  /// In en, this message translates to:
  /// **'Loading time has passed.'**
  String get err_loading_time_passed;

  /// No description provided for @err_vehicle_not_available.
  ///
  /// In en, this message translates to:
  /// **'This vehicle is not available.'**
  String get err_vehicle_not_available;

  /// No description provided for @err_ref_not_found.
  ///
  /// In en, this message translates to:
  /// **'One of the chosen items no longer exists.'**
  String get err_ref_not_found;

  /// No description provided for @err_role_in_use.
  ///
  /// In en, this message translates to:
  /// **'People still hold this role. Remove it from them first.'**
  String get err_role_in_use;

  /// No description provided for @err_role_self_edit_forbidden.
  ///
  /// In en, this message translates to:
  /// **'You cannot change the rights of a role you hold yourself. Ask another administrator.'**
  String get err_role_self_edit_forbidden;

  /// No description provided for @err_privilege_escalation_forbidden.
  ///
  /// In en, this message translates to:
  /// **'You can only give rights that you hold yourself.'**
  String get err_privilege_escalation_forbidden;

  /// No description provided for @err_system_role_protected.
  ///
  /// In en, this message translates to:
  /// **'This is a system role. This change would lock people out, so it is not allowed.'**
  String get err_system_role_protected;

  /// No description provided for @err_dependencies_exist.
  ///
  /// In en, this message translates to:
  /// **'This is still in use, so it cannot be deactivated. Move or remove what uses it first.'**
  String get err_dependencies_exist;

  /// No description provided for @err_branch_has_employees.
  ///
  /// In en, this message translates to:
  /// **'This branch still has active employees. Move them to another branch first.'**
  String get err_branch_has_employees;

  /// No description provided for @err_level_in_use.
  ///
  /// In en, this message translates to:
  /// **'People still hold this level in this vertical. Move them first, then switch it off.'**
  String get err_level_in_use;

  /// No description provided for @err_level_locked.
  ///
  /// In en, this message translates to:
  /// **'Levels 1 and 2 cannot be switched off.'**
  String get err_level_locked;

  /// No description provided for @err_reporting_loop.
  ///
  /// In en, this message translates to:
  /// **'This reporting line would loop back to the same person. Choose another manager.'**
  String get err_reporting_loop;

  /// No description provided for @err_delegation_overlap.
  ///
  /// In en, this message translates to:
  /// **'This person already has a delegate for these dates.'**
  String get err_delegation_overlap;

  /// No description provided for @err_alias_taken.
  ///
  /// In en, this message translates to:
  /// **'This alternate name already belongs to another place.'**
  String get err_alias_taken;

  /// No description provided for @err_similar_exists.
  ///
  /// In en, this message translates to:
  /// **'A very similar entry already exists.'**
  String get err_similar_exists;

  /// No description provided for @err_import_has_errors.
  ///
  /// In en, this message translates to:
  /// **'The file still has errors. Fix them and upload again.'**
  String get err_import_has_errors;

  /// No description provided for @err_import_prerequisite_missing.
  ///
  /// In en, this message translates to:
  /// **'Load the earlier masters first, then try this import.'**
  String get err_import_prerequisite_missing;

  /// No description provided for @err_import_file_invalid.
  ///
  /// In en, this message translates to:
  /// **'The file could not be read. Use the ATOL template.'**
  String get err_import_file_invalid;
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
