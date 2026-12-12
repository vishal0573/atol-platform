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
  /// GlobalMaterialLocalizations.delegates.
  ///
  /// Additional delegates can be added by appending to this list in
  /// MaterialApp. This list does not have to be used at all if a custom list
  /// of delegates is preferred or required.
  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates =
      <LocalizationsDelegate<dynamic>>[
        delegate,
        ...GlobalMaterialLocalizations.delegates,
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

  /// No description provided for @err_export_limit_reached.
  ///
  /// In en, this message translates to:
  /// **'Too many exports running. Try later.'**
  String get err_export_limit_reached;

  /// No description provided for @err_export_too_large.
  ///
  /// In en, this message translates to:
  /// **'Too many rows to export. Narrow the filters.'**
  String get err_export_too_large;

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

  /// No description provided for @err_ai_disabled.
  ///
  /// In en, this message translates to:
  /// **'Smart suggestions are switched off.'**
  String get err_ai_disabled;

  /// No description provided for @err_ai_not_consented.
  ///
  /// In en, this message translates to:
  /// **'Smart suggestions are not approved here.'**
  String get err_ai_not_consented;

  /// No description provided for @err_ai_output_invalid.
  ///
  /// In en, this message translates to:
  /// **'Smart suggestion failed. Try again.'**
  String get err_ai_output_invalid;

  /// No description provided for @err_mailbox_not_connected.
  ///
  /// In en, this message translates to:
  /// **'Mailbox is not connected.'**
  String get err_mailbox_not_connected;

  /// No description provided for @err_email_domain_not_allowed.
  ///
  /// In en, this message translates to:
  /// **'Only ATOL mailboxes can be connected.'**
  String get err_email_domain_not_allowed;

  /// No description provided for @err_language_not_supported.
  ///
  /// In en, this message translates to:
  /// **'Only English and Hindi are supported.'**
  String get err_language_not_supported;

  /// No description provided for @err_draft_already_sent.
  ///
  /// In en, this message translates to:
  /// **'Email was already sent.'**
  String get err_draft_already_sent;

  /// No description provided for @err_signed_url_invalid.
  ///
  /// In en, this message translates to:
  /// **'This download link has expired. Open the document again.'**
  String get err_signed_url_invalid;

  /// No description provided for @err_maps_daily_cap_reached.
  ///
  /// In en, this message translates to:
  /// **'Daily map limit reached. Try tomorrow.'**
  String get err_maps_daily_cap_reached;

  /// No description provided for @err_ai_question_refused.
  ///
  /// In en, this message translates to:
  /// **'This question cannot be answered here.'**
  String get err_ai_question_refused;

  /// No description provided for @err_audience_empty.
  ///
  /// In en, this message translates to:
  /// **'No one matches this audience.'**
  String get err_audience_empty;

  /// No description provided for @err_legacy_token_not_found.
  ///
  /// In en, this message translates to:
  /// **'This token is not recognised'**
  String get err_legacy_token_not_found;

  /// No description provided for @err_legacy_token_unusable.
  ///
  /// In en, this message translates to:
  /// **'This token cannot be used'**
  String get err_legacy_token_unusable;

  /// No description provided for @err_legacy_disabled.
  ///
  /// In en, this message translates to:
  /// **'The legacy integration is switched off'**
  String get err_legacy_disabled;

  /// No description provided for @err_claim_not_stuck.
  ///
  /// In en, this message translates to:
  /// **'This request is not stuck: it is not claimed, was already applied, or was claimed less than 10 minutes ago.'**
  String get err_claim_not_stuck;

  /// No description provided for @err_flag_not_licensed.
  ///
  /// In en, this message translates to:
  /// **'This feature belongs to a later phase that is not licensed yet, so it cannot be switched on.'**
  String get err_flag_not_licensed;

  /// No description provided for @err_scope_request_closed.
  ///
  /// In en, this message translates to:
  /// **'This request for new scope is already closed.'**
  String get err_scope_request_closed;

  /// No description provided for @err_legacy_sync_not_retryable.
  ///
  /// In en, this message translates to:
  /// **'Only a failed sync can be retried'**
  String get err_legacy_sync_not_retryable;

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

  /// No description provided for @avail_title.
  ///
  /// In en, this message translates to:
  /// **'My vehicles'**
  String get avail_title;

  /// No description provided for @avail_empty_title.
  ///
  /// In en, this message translates to:
  /// **'No vehicles yet'**
  String get avail_empty_title;

  /// No description provided for @avail_empty_body.
  ///
  /// In en, this message translates to:
  /// **'Tap Add a vehicle to add your first one. ATOL can then offer you loads.'**
  String get avail_empty_body;

  /// No description provided for @avail_none.
  ///
  /// In en, this message translates to:
  /// **'You have not told ATOL about this vehicle yet.'**
  String get avail_none;

  /// No description provided for @avail_set_free.
  ///
  /// In en, this message translates to:
  /// **'Tell when it is free'**
  String get avail_set_free;

  /// No description provided for @avail_set_not.
  ///
  /// In en, this message translates to:
  /// **'Not available'**
  String get avail_set_not;

  /// No description provided for @avail_free_line.
  ///
  /// In en, this message translates to:
  /// **'Free from {at} at {place}'**
  String avail_free_line(String at, String place);

  /// No description provided for @avail_blocked.
  ///
  /// In en, this message translates to:
  /// **'This vehicle is blocked. Call ATOL traffic.'**
  String get avail_blocked;

  /// No description provided for @avail_form_title.
  ///
  /// In en, this message translates to:
  /// **'When is it free?'**
  String get avail_form_title;

  /// No description provided for @avail_pin_label.
  ///
  /// In en, this message translates to:
  /// **'PIN code of the place where it is free'**
  String get avail_pin_label;

  /// No description provided for @avail_pin_helper.
  ///
  /// In en, this message translates to:
  /// **'The city fills in by itself.'**
  String get avail_pin_helper;

  /// No description provided for @avail_pin_needed.
  ///
  /// In en, this message translates to:
  /// **'Enter the 6-digit PIN code first.'**
  String get avail_pin_needed;

  /// No description provided for @avail_when.
  ///
  /// In en, this message translates to:
  /// **'Free from'**
  String get avail_when;

  /// No description provided for @avail_date.
  ///
  /// In en, this message translates to:
  /// **'Date'**
  String get avail_date;

  /// No description provided for @avail_time.
  ///
  /// In en, this message translates to:
  /// **'Time'**
  String get avail_time;

  /// No description provided for @avail_save.
  ///
  /// In en, this message translates to:
  /// **'Save: vehicle is free'**
  String get avail_save;

  /// No description provided for @avail_saved.
  ///
  /// In en, this message translates to:
  /// **'Saved. ATOL can see it now.'**
  String get avail_saved;

  /// No description provided for @avail_saved_not.
  ///
  /// In en, this message translates to:
  /// **'Saved: not available.'**
  String get avail_saved_not;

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

  /// No description provided for @enq_type_vehicles.
  ///
  /// In en, this message translates to:
  /// **'Vehicles'**
  String get enq_type_vehicles;

  /// No description provided for @enq_type_rfq.
  ///
  /// In en, this message translates to:
  /// **'Large enquiry (RFQ)'**
  String get enq_type_rfq;

  /// No description provided for @enq_copy_previous.
  ///
  /// In en, this message translates to:
  /// **'Copy previous'**
  String get enq_copy_previous;

  /// No description provided for @enq_copy_title.
  ///
  /// In en, this message translates to:
  /// **'Choose a past enquiry'**
  String get enq_copy_title;

  /// No description provided for @enq_copy_empty.
  ///
  /// In en, this message translates to:
  /// **'No past enquiries to copy yet.'**
  String get enq_copy_empty;

  /// No description provided for @enq_copy_empty_body.
  ///
  /// In en, this message translates to:
  /// **'Post your first enquiry, then you can copy it next time.'**
  String get enq_copy_empty_body;

  /// No description provided for @enq_copy_done.
  ///
  /// In en, this message translates to:
  /// **'Copied from {number}. Choose the loading date and time.'**
  String enq_copy_done(String number);

  /// No description provided for @enq_copy_keep_note.
  ///
  /// In en, this message translates to:
  /// **'The date is not copied. The customer file is not copied.'**
  String get enq_copy_keep_note;

  /// No description provided for @enq_attach_title.
  ///
  /// In en, this message translates to:
  /// **'Customer email or RFQ'**
  String get enq_attach_title;

  /// No description provided for @enq_attach_pick.
  ///
  /// In en, this message translates to:
  /// **'Attach file'**
  String get enq_attach_pick;

  /// No description provided for @enq_attach_help.
  ///
  /// In en, this message translates to:
  /// **'PDF, Excel, Word, email or photo. Up to 25 MB.'**
  String get enq_attach_help;

  /// No description provided for @enq_attach_required.
  ///
  /// In en, this message translates to:
  /// **'Attach the customer email or RFQ'**
  String get enq_attach_required;

  /// No description provided for @enq_attach_type.
  ///
  /// In en, this message translates to:
  /// **'This file type is not allowed. Use PDF, Excel, Word, email or photo.'**
  String get enq_attach_type;

  /// No description provided for @enq_attach_size.
  ///
  /// In en, this message translates to:
  /// **'This file is larger than 25 MB.'**
  String get enq_attach_size;

  /// No description provided for @enq_attach_empty.
  ///
  /// In en, this message translates to:
  /// **'This file is empty.'**
  String get enq_attach_empty;

  /// No description provided for @enq_attach_remove.
  ///
  /// In en, this message translates to:
  /// **'Remove file'**
  String get enq_attach_remove;

  /// No description provided for @enq_attach_uploading.
  ///
  /// In en, this message translates to:
  /// **'Sending the file...'**
  String get enq_attach_uploading;

  /// No description provided for @enq_attach_gone.
  ///
  /// In en, this message translates to:
  /// **'A file is no longer on this phone. Attach it again.'**
  String get enq_attach_gone;

  /// No description provided for @enq_branches_only_title.
  ///
  /// In en, this message translates to:
  /// **'Goes to ATOL branches only'**
  String get enq_branches_only_title;

  /// No description provided for @enq_branches_only_body.
  ///
  /// In en, this message translates to:
  /// **'An RFQ is never sent to brokers or lorry owners.'**
  String get enq_branches_only_body;

  /// No description provided for @enq_summary.
  ///
  /// In en, this message translates to:
  /// **'Short summary'**
  String get enq_summary;

  /// No description provided for @enq_draft_restored.
  ///
  /// In en, this message translates to:
  /// **'Your saved draft was brought back.'**
  String get enq_draft_restored;

  /// No description provided for @enq_draft_discard.
  ///
  /// In en, this message translates to:
  /// **'Discard draft'**
  String get enq_draft_discard;

  /// No description provided for @enq_draft_kept.
  ///
  /// In en, this message translates to:
  /// **'Saved on this phone. Connect to the internet and tap Post.'**
  String get enq_draft_kept;

  /// No description provided for @enq_duplicate_list.
  ///
  /// In en, this message translates to:
  /// **'Similar enquiries'**
  String get enq_duplicate_list;

  /// No description provided for @enq_duplicate_owner.
  ///
  /// In en, this message translates to:
  /// **'Owner: {name}'**
  String enq_duplicate_owner(String name);

  /// No description provided for @enq_duplicate_hidden.
  ///
  /// In en, this message translates to:
  /// **'{count} more in branches you cannot open.'**
  String enq_duplicate_hidden(int count);

  /// No description provided for @enq_duplicate_reason.
  ///
  /// In en, this message translates to:
  /// **'Why post it again?'**
  String get enq_duplicate_reason;

  /// No description provided for @enq_duplicate_reason_short.
  ///
  /// In en, this message translates to:
  /// **'Write the reason.'**
  String get enq_duplicate_reason_short;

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

  /// No description provided for @push_channel_requirements.
  ///
  /// In en, this message translates to:
  /// **'Requirements'**
  String get push_channel_requirements;

  /// No description provided for @push_channel_critical.
  ///
  /// In en, this message translates to:
  /// **'Urgent requirements'**
  String get push_channel_critical;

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

  /// No description provided for @common_back.
  ///
  /// In en, this message translates to:
  /// **'Go back'**
  String get common_back;

  /// No description provided for @rate_voice_tooltip.
  ///
  /// In en, this message translates to:
  /// **'Say the rate'**
  String get rate_voice_tooltip;

  /// No description provided for @rate_voice_stop.
  ///
  /// In en, this message translates to:
  /// **'Stop listening'**
  String get rate_voice_stop;

  /// No description provided for @rate_voice_listening.
  ///
  /// In en, this message translates to:
  /// **'Listening. Say the rate, for example \"fifteen thousand\".'**
  String get rate_voice_listening;

  /// No description provided for @rate_voice_heard.
  ///
  /// In en, this message translates to:
  /// **'Heard this. Please check the rate.'**
  String get rate_voice_heard;

  /// No description provided for @rate_voice_not_understood.
  ///
  /// In en, this message translates to:
  /// **'Could not understand. Say the rate again or type it.'**
  String get rate_voice_not_understood;

  /// No description provided for @rate_voice_unavailable.
  ///
  /// In en, this message translates to:
  /// **'Voice is not available on this phone. Please type the rate.'**
  String get rate_voice_unavailable;

  /// No description provided for @voice_mic_blocked.
  ///
  /// In en, this message translates to:
  /// **'Microphone is blocked. Allow it in Settings to speak the rate.'**
  String get voice_mic_blocked;

  /// No description provided for @logout_unsent_title.
  ///
  /// In en, this message translates to:
  /// **'Items not sent'**
  String get logout_unsent_title;

  /// No description provided for @logout_unsent_body.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 item not sent will be removed. Sign out anyway?} other{{count} items not sent will be removed. Sign out anyway?}}'**
  String logout_unsent_body(int count);

  /// No description provided for @rate_words.
  ///
  /// In en, this message translates to:
  /// **'In words: {words} rupees'**
  String rate_words(String words);

  /// No description provided for @quote_title.
  ///
  /// In en, this message translates to:
  /// **'Your quotation'**
  String get quote_title;

  /// No description provided for @quote_edit_title.
  ///
  /// In en, this message translates to:
  /// **'Change your quotation'**
  String get quote_edit_title;

  /// No description provided for @quote_now.
  ///
  /// In en, this message translates to:
  /// **'Send quotation'**
  String get quote_now;

  /// No description provided for @quote_rate_label.
  ///
  /// In en, this message translates to:
  /// **'Rate per vehicle (₹)'**
  String get quote_rate_label;

  /// No description provided for @quote_rate_required.
  ///
  /// In en, this message translates to:
  /// **'Enter the rate in numbers'**
  String get quote_rate_required;

  /// No description provided for @quote_rate_too_high.
  ///
  /// In en, this message translates to:
  /// **'This rate is too high. Please check.'**
  String get quote_rate_too_high;

  /// No description provided for @quote_qty_label.
  ///
  /// In en, this message translates to:
  /// **'How many vehicles can you give'**
  String get quote_qty_label;

  /// No description provided for @quote_qty_less.
  ///
  /// In en, this message translates to:
  /// **'One less'**
  String get quote_qty_less;

  /// No description provided for @quote_qty_more.
  ///
  /// In en, this message translates to:
  /// **'One more'**
  String get quote_qty_more;

  /// No description provided for @quote_availability_label.
  ///
  /// In en, this message translates to:
  /// **'When will the vehicle be free'**
  String get quote_availability_label;

  /// No description provided for @quote_avail_now.
  ///
  /// In en, this message translates to:
  /// **'Available today'**
  String get quote_avail_now;

  /// No description provided for @quote_avail_later.
  ///
  /// In en, this message translates to:
  /// **'Another date'**
  String get quote_avail_later;

  /// No description provided for @quote_avail_date.
  ///
  /// In en, this message translates to:
  /// **'Choose date'**
  String get quote_avail_date;

  /// No description provided for @quote_avail_time.
  ///
  /// In en, this message translates to:
  /// **'Choose time'**
  String get quote_avail_time;

  /// No description provided for @quote_date_required.
  ///
  /// In en, this message translates to:
  /// **'Choose the date'**
  String get quote_date_required;

  /// No description provided for @quote_remarks_label.
  ///
  /// In en, this message translates to:
  /// **'Remarks (optional)'**
  String get quote_remarks_label;

  /// No description provided for @quote_pick_line.
  ///
  /// In en, this message translates to:
  /// **'Which vehicle line'**
  String get quote_pick_line;

  /// No description provided for @quote_last_rate.
  ///
  /// In en, this message translates to:
  /// **'Your last rate on this route: {rate} ({date})'**
  String quote_last_rate(String rate, String date);

  /// No description provided for @quote_revision.
  ///
  /// In en, this message translates to:
  /// **'Changed {n} times'**
  String quote_revision(int n);

  /// No description provided for @quote_submit.
  ///
  /// In en, this message translates to:
  /// **'Submit quotation'**
  String get quote_submit;

  /// No description provided for @quote_save.
  ///
  /// In en, this message translates to:
  /// **'Save changes'**
  String get quote_save;

  /// No description provided for @quote_withdraw.
  ///
  /// In en, this message translates to:
  /// **'Withdraw quote'**
  String get quote_withdraw;

  /// No description provided for @quote_not_available.
  ///
  /// In en, this message translates to:
  /// **'Cannot supply'**
  String get quote_not_available;

  /// No description provided for @quote_confirm_title.
  ///
  /// In en, this message translates to:
  /// **'Send this quotation?'**
  String get quote_confirm_title;

  /// No description provided for @quote_confirm_body.
  ///
  /// In en, this message translates to:
  /// **'{rate} per vehicle, {qty} vehicle(s), {route}. Send?'**
  String quote_confirm_body(String rate, int qty, String route);

  /// No description provided for @quote_confirm_yes.
  ///
  /// In en, this message translates to:
  /// **'Yes, send'**
  String get quote_confirm_yes;

  /// No description provided for @quote_sent.
  ///
  /// In en, this message translates to:
  /// **'Quotation sent'**
  String get quote_sent;

  /// No description provided for @quote_updated.
  ///
  /// In en, this message translates to:
  /// **'Quotation changed'**
  String get quote_updated;

  /// No description provided for @quote_decline_title.
  ///
  /// In en, this message translates to:
  /// **'Cannot supply?'**
  String get quote_decline_title;

  /// No description provided for @quote_decline_body.
  ///
  /// In en, this message translates to:
  /// **'We will tell ATOL that you cannot give a vehicle for this requirement.'**
  String get quote_decline_body;

  /// No description provided for @quote_decline_yes.
  ///
  /// In en, this message translates to:
  /// **'Yes, cannot supply'**
  String get quote_decline_yes;

  /// No description provided for @quote_declined_done.
  ///
  /// In en, this message translates to:
  /// **'ATOL has been told'**
  String get quote_declined_done;

  /// No description provided for @quote_withdraw_title.
  ///
  /// In en, this message translates to:
  /// **'Withdraw this quotation?'**
  String get quote_withdraw_title;

  /// No description provided for @quote_withdraw_body.
  ///
  /// In en, this message translates to:
  /// **'ATOL will no longer see your rate. You can send a new quotation until the quote time ends.'**
  String get quote_withdraw_body;

  /// No description provided for @quote_withdraw_yes.
  ///
  /// In en, this message translates to:
  /// **'Withdraw'**
  String get quote_withdraw_yes;

  /// No description provided for @quote_withdraw_keep.
  ///
  /// In en, this message translates to:
  /// **'Keep it'**
  String get quote_withdraw_keep;

  /// No description provided for @quote_withdrawn_done.
  ///
  /// In en, this message translates to:
  /// **'Quotation withdrawn'**
  String get quote_withdrawn_done;

  /// No description provided for @quote_not_sent_body.
  ///
  /// In en, this message translates to:
  /// **'Your quotation is saved on this phone and will be sent when the network returns.'**
  String get quote_not_sent_body;

  /// No description provided for @quote_cancel_unsent.
  ///
  /// In en, this message translates to:
  /// **'Cancel and write again'**
  String get quote_cancel_unsent;

  /// No description provided for @quotes_title.
  ///
  /// In en, this message translates to:
  /// **'My quotes'**
  String get quotes_title;

  /// No description provided for @quotes_filter_all.
  ///
  /// In en, this message translates to:
  /// **'All'**
  String get quotes_filter_all;

  /// No description provided for @quotes_filter_pending.
  ///
  /// In en, this message translates to:
  /// **'Waiting'**
  String get quotes_filter_pending;

  /// No description provided for @quotes_filter_selected.
  ///
  /// In en, this message translates to:
  /// **'Selected'**
  String get quotes_filter_selected;

  /// No description provided for @quotes_filter_not_selected.
  ///
  /// In en, this message translates to:
  /// **'Not selected'**
  String get quotes_filter_not_selected;

  /// No description provided for @quotes_empty_title.
  ///
  /// In en, this message translates to:
  /// **'No quotations yet'**
  String get quotes_empty_title;

  /// No description provided for @quotes_empty_body.
  ///
  /// In en, this message translates to:
  /// **'Quotations you send will show here.'**
  String get quotes_empty_body;

  /// No description provided for @quotes_requirement_unknown.
  ///
  /// In en, this message translates to:
  /// **'Requirement'**
  String get quotes_requirement_unknown;

  /// No description provided for @quotes_vehicles_offered.
  ///
  /// In en, this message translates to:
  /// **'{n} vehicle(s) offered'**
  String quotes_vehicles_offered(int n);

  /// No description provided for @quotes_sent_on.
  ///
  /// In en, this message translates to:
  /// **'Sent {when}'**
  String quotes_sent_on(String when);

  /// No description provided for @quotes_edit_until.
  ///
  /// In en, this message translates to:
  /// **'You can change it until {when}'**
  String quotes_edit_until(String when);

  /// No description provided for @quotes_unsent_title.
  ///
  /// In en, this message translates to:
  /// **'New quotation'**
  String get quotes_unsent_title;

  /// No description provided for @assist_title.
  ///
  /// In en, this message translates to:
  /// **'Enter vendor rate'**
  String get assist_title;

  /// No description provided for @assist_vendor_label.
  ///
  /// In en, this message translates to:
  /// **'Vendor'**
  String get assist_vendor_label;

  /// No description provided for @assist_pick_vendor.
  ///
  /// In en, this message translates to:
  /// **'Choose vendor'**
  String get assist_pick_vendor;

  /// No description provided for @assist_vendor_required.
  ///
  /// In en, this message translates to:
  /// **'Choose the vendor'**
  String get assist_vendor_required;

  /// No description provided for @assist_source_label.
  ///
  /// In en, this message translates to:
  /// **'How did you get the rate'**
  String get assist_source_label;

  /// No description provided for @assist_source_phone.
  ///
  /// In en, this message translates to:
  /// **'Phone call'**
  String get assist_source_phone;

  /// No description provided for @assist_source_whatsapp.
  ///
  /// In en, this message translates to:
  /// **'WhatsApp reply'**
  String get assist_source_whatsapp;

  /// No description provided for @assist_note_label.
  ///
  /// In en, this message translates to:
  /// **'Call note (optional)'**
  String get assist_note_label;

  /// No description provided for @assist_save.
  ///
  /// In en, this message translates to:
  /// **'Save rate'**
  String get assist_save;

  /// No description provided for @assist_confirm_title.
  ///
  /// In en, this message translates to:
  /// **'Save this rate?'**
  String get assist_confirm_title;

  /// No description provided for @assist_confirm_body.
  ///
  /// In en, this message translates to:
  /// **'{vendor}: {rate} per vehicle, {qty} vehicle(s). Save?'**
  String assist_confirm_body(String vendor, String rate, int qty);

  /// No description provided for @assist_confirm_yes.
  ///
  /// In en, this message translates to:
  /// **'Yes, save'**
  String get assist_confirm_yes;

  /// No description provided for @assist_saved.
  ///
  /// In en, this message translates to:
  /// **'Rate saved'**
  String get assist_saved;

  /// No description provided for @tasks_title.
  ///
  /// In en, this message translates to:
  /// **'Tasks'**
  String get tasks_title;

  /// No description provided for @tasks_mine.
  ///
  /// In en, this message translates to:
  /// **'My tasks'**
  String get tasks_mine;

  /// No description provided for @tasks_team.
  ///
  /// In en, this message translates to:
  /// **'My team'**
  String get tasks_team;

  /// No description provided for @tasks_filter_flagged.
  ///
  /// In en, this message translates to:
  /// **'Needs reassignment only'**
  String get tasks_filter_flagged;

  /// No description provided for @task_flagged_note.
  ///
  /// In en, this message translates to:
  /// **'The owner of this task left or moved. A manager must give it to someone else.'**
  String get task_flagged_note;

  /// No description provided for @tasks_empty_title.
  ///
  /// In en, this message translates to:
  /// **'No tasks'**
  String get tasks_empty_title;

  /// No description provided for @tasks_empty_body.
  ///
  /// In en, this message translates to:
  /// **'New tasks will show here.'**
  String get tasks_empty_body;

  /// No description provided for @tasks_overdue_count.
  ///
  /// In en, this message translates to:
  /// **'{n} late'**
  String tasks_overdue_count(int n);

  /// No description provided for @task_detail_title.
  ///
  /// In en, this message translates to:
  /// **'Task'**
  String get task_detail_title;

  /// No description provided for @task_acknowledge.
  ///
  /// In en, this message translates to:
  /// **'Seen, I will do it'**
  String get task_acknowledge;

  /// No description provided for @task_acknowledged.
  ///
  /// In en, this message translates to:
  /// **'Task acknowledged'**
  String get task_acknowledged;

  /// No description provided for @task_assigned_to.
  ///
  /// In en, this message translates to:
  /// **'With: {name}'**
  String task_assigned_to(String name);

  /// No description provided for @task_left.
  ///
  /// In en, this message translates to:
  /// **'{time} left'**
  String task_left(String time);

  /// No description provided for @task_late_by.
  ///
  /// In en, this message translates to:
  /// **'Late by {time}'**
  String task_late_by(String time);

  /// No description provided for @task_due_at.
  ///
  /// In en, this message translates to:
  /// **'Due {when}'**
  String task_due_at(String when);

  /// No description provided for @task_dur_dh.
  ///
  /// In en, this message translates to:
  /// **'{d} day {h} h'**
  String task_dur_dh(int d, int h);

  /// No description provided for @task_dur_hm.
  ///
  /// In en, this message translates to:
  /// **'{h} h {m} min'**
  String task_dur_hm(int h, int m);

  /// No description provided for @task_dur_m.
  ///
  /// In en, this message translates to:
  /// **'{m} min'**
  String task_dur_m(int m);

  /// No description provided for @task_dur_lt1.
  ///
  /// In en, this message translates to:
  /// **'under 1 min'**
  String get task_dur_lt1;

  /// No description provided for @task_owner.
  ///
  /// In en, this message translates to:
  /// **'Owner'**
  String get task_owner;

  /// No description provided for @task_branch.
  ///
  /// In en, this message translates to:
  /// **'Branch'**
  String get task_branch;

  /// No description provided for @task_need_help.
  ///
  /// In en, this message translates to:
  /// **'Need help'**
  String get task_need_help;

  /// No description provided for @task_help_title.
  ///
  /// In en, this message translates to:
  /// **'Ask for help'**
  String get task_help_title;

  /// No description provided for @task_help_reason.
  ///
  /// In en, this message translates to:
  /// **'Why do you need help'**
  String get task_help_reason;

  /// No description provided for @task_help_send.
  ///
  /// In en, this message translates to:
  /// **'Send'**
  String get task_help_send;

  /// No description provided for @task_help_sent.
  ///
  /// In en, this message translates to:
  /// **'Your manager has been told'**
  String get task_help_sent;

  /// No description provided for @task_escalation_steps.
  ///
  /// In en, this message translates to:
  /// **'Escalation steps'**
  String get task_escalation_steps;

  /// No description provided for @task_no_escalation.
  ///
  /// In en, this message translates to:
  /// **'Not escalated'**
  String get task_no_escalation;

  /// No description provided for @task_sent_to.
  ///
  /// In en, this message translates to:
  /// **'Sent to {name}'**
  String task_sent_to(String name);

  /// No description provided for @task_fired_at.
  ///
  /// In en, this message translates to:
  /// **'At {when}'**
  String task_fired_at(String when);

  /// No description provided for @task_step_acknowledged.
  ///
  /// In en, this message translates to:
  /// **'Seen by {name}'**
  String task_step_acknowledged(String name);

  /// No description provided for @task_step_waiting.
  ///
  /// In en, this message translates to:
  /// **'Waiting to be seen'**
  String get task_step_waiting;

  /// No description provided for @task_escalation_ack.
  ///
  /// In en, this message translates to:
  /// **'I have seen this'**
  String get task_escalation_ack;

  /// No description provided for @task_escalation_acknowledged.
  ///
  /// In en, this message translates to:
  /// **'Escalation acknowledged'**
  String get task_escalation_acknowledged;

  /// No description provided for @task_type_branch_ack.
  ///
  /// In en, this message translates to:
  /// **'Acknowledge new requirement'**
  String get task_type_branch_ack;

  /// No description provided for @task_type_quote_collection.
  ///
  /// In en, this message translates to:
  /// **'Collect quotations'**
  String get task_type_quote_collection;

  /// No description provided for @task_type_rate_to_client.
  ///
  /// In en, this message translates to:
  /// **'Send rate to client'**
  String get task_type_rate_to_client;

  /// No description provided for @task_type_placement_confirm.
  ///
  /// In en, this message translates to:
  /// **'Confirm vehicle'**
  String get task_type_placement_confirm;

  /// No description provided for @task_type_email_reply.
  ///
  /// In en, this message translates to:
  /// **'Reply to email'**
  String get task_type_email_reply;

  /// No description provided for @task_type_wa_reply.
  ///
  /// In en, this message translates to:
  /// **'Reply on WhatsApp'**
  String get task_type_wa_reply;

  /// No description provided for @task_type_promise_followup.
  ///
  /// In en, this message translates to:
  /// **'Follow up on promise'**
  String get task_type_promise_followup;

  /// No description provided for @task_type_approval.
  ///
  /// In en, this message translates to:
  /// **'Approval'**
  String get task_type_approval;

  /// No description provided for @task_type_general.
  ///
  /// In en, this message translates to:
  /// **'Task'**
  String get task_type_general;

  /// No description provided for @task_reason_ack_overdue.
  ///
  /// In en, this message translates to:
  /// **'Not acknowledged in time'**
  String get task_reason_ack_overdue;

  /// No description provided for @task_reason_quote_overdue.
  ///
  /// In en, this message translates to:
  /// **'Quotations are late'**
  String get task_reason_quote_overdue;

  /// No description provided for @task_reason_rate_not_updated.
  ///
  /// In en, this message translates to:
  /// **'Rate not updated'**
  String get task_reason_rate_not_updated;

  /// No description provided for @task_reason_confirm_overdue.
  ///
  /// In en, this message translates to:
  /// **'Vehicle confirmation is late'**
  String get task_reason_confirm_overdue;

  /// No description provided for @task_reason_email_sla.
  ///
  /// In en, this message translates to:
  /// **'Email not answered in time'**
  String get task_reason_email_sla;

  /// No description provided for @task_reason_failed_placement.
  ///
  /// In en, this message translates to:
  /// **'Placement failed'**
  String get task_reason_failed_placement;

  /// No description provided for @task_reason_manual.
  ///
  /// In en, this message translates to:
  /// **'Help asked by the owner'**
  String get task_reason_manual;

  /// No description provided for @wa_title.
  ///
  /// In en, this message translates to:
  /// **'WhatsApp'**
  String get wa_title;

  /// No description provided for @wa_empty_title.
  ///
  /// In en, this message translates to:
  /// **'No conversations for you'**
  String get wa_empty_title;

  /// No description provided for @wa_empty_body.
  ///
  /// In en, this message translates to:
  /// **'Messages assigned to you will show here.'**
  String get wa_empty_body;

  /// No description provided for @wa_not_connected_title.
  ///
  /// In en, this message translates to:
  /// **'WhatsApp is not connected yet'**
  String get wa_not_connected_title;

  /// No description provided for @wa_not_connected_body.
  ///
  /// In en, this message translates to:
  /// **'WhatsApp is not connected yet. Messages will appear here once ATOL connects it.'**
  String get wa_not_connected_body;

  /// No description provided for @wa_unknown_contact.
  ///
  /// In en, this message translates to:
  /// **'Number not in vendor list'**
  String get wa_unknown_contact;

  /// No description provided for @wa_media_message.
  ///
  /// In en, this message translates to:
  /// **'Photo or file'**
  String get wa_media_message;

  /// No description provided for @wa_unread.
  ///
  /// In en, this message translates to:
  /// **'{n} new'**
  String wa_unread(int n);

  /// No description provided for @wa_window_open.
  ///
  /// In en, this message translates to:
  /// **'Can reply'**
  String get wa_window_open;

  /// No description provided for @wa_window_closed_chip.
  ///
  /// In en, this message translates to:
  /// **'Template only'**
  String get wa_window_closed_chip;

  /// No description provided for @wa_no_messages.
  ///
  /// In en, this message translates to:
  /// **'No messages yet'**
  String get wa_no_messages;

  /// No description provided for @wa_reply_hint.
  ///
  /// In en, this message translates to:
  /// **'Write a reply'**
  String get wa_reply_hint;

  /// No description provided for @wa_send.
  ///
  /// In en, this message translates to:
  /// **'Send'**
  String get wa_send;

  /// No description provided for @wa_quick_replies.
  ///
  /// In en, this message translates to:
  /// **'Quick replies'**
  String get wa_quick_replies;

  /// No description provided for @wa_no_quick_replies.
  ///
  /// In en, this message translates to:
  /// **'No quick replies saved.'**
  String get wa_no_quick_replies;

  /// No description provided for @wa_send_template.
  ///
  /// In en, this message translates to:
  /// **'Send approved template'**
  String get wa_send_template;

  /// No description provided for @wa_template_title.
  ///
  /// In en, this message translates to:
  /// **'Choose template'**
  String get wa_template_title;

  /// No description provided for @wa_template_hint.
  ///
  /// In en, this message translates to:
  /// **'The 24-hour window is closed. Only an approved template can be sent.'**
  String get wa_template_hint;

  /// No description provided for @wa_template_none_title.
  ///
  /// In en, this message translates to:
  /// **'No template available'**
  String get wa_template_none_title;

  /// No description provided for @wa_template_none_body.
  ///
  /// In en, this message translates to:
  /// **'No approved template found. Ask the admin.'**
  String get wa_template_none_body;

  /// No description provided for @wa_template_forbidden_body.
  ///
  /// In en, this message translates to:
  /// **'You cannot see the template list. Ask the admin.'**
  String get wa_template_forbidden_body;

  /// No description provided for @wa_template_value_required.
  ///
  /// In en, this message translates to:
  /// **'This is needed'**
  String get wa_template_value_required;

  /// No description provided for @wa_template_send.
  ///
  /// In en, this message translates to:
  /// **'Send template'**
  String get wa_template_send;

  /// No description provided for @wa_template_sent.
  ///
  /// In en, this message translates to:
  /// **'Template sent'**
  String get wa_template_sent;

  /// No description provided for @notif_title.
  ///
  /// In en, this message translates to:
  /// **'Notifications'**
  String get notif_title;

  /// No description provided for @notif_mark_all_read.
  ///
  /// In en, this message translates to:
  /// **'Mark all as read'**
  String get notif_mark_all_read;

  /// No description provided for @notif_bell_unread.
  ///
  /// In en, this message translates to:
  /// **'Notifications, {n} new'**
  String notif_bell_unread(int n);

  /// No description provided for @notif_new.
  ///
  /// In en, this message translates to:
  /// **'New'**
  String get notif_new;

  /// No description provided for @notif_acknowledge.
  ///
  /// In en, this message translates to:
  /// **'Got it'**
  String get notif_acknowledge;

  /// No description provided for @notif_acknowledged.
  ///
  /// In en, this message translates to:
  /// **'Acknowledged'**
  String get notif_acknowledged;

  /// No description provided for @notif_empty_title.
  ///
  /// In en, this message translates to:
  /// **'No notifications'**
  String get notif_empty_title;

  /// No description provided for @notif_empty_body.
  ///
  /// In en, this message translates to:
  /// **'New alerts will show here.'**
  String get notif_empty_body;

  /// No description provided for @notif_generic_title.
  ///
  /// In en, this message translates to:
  /// **'New notification'**
  String get notif_generic_title;

  /// No description provided for @notif_type_requirement_posted.
  ///
  /// In en, this message translates to:
  /// **'New requirement'**
  String get notif_type_requirement_posted;

  /// No description provided for @notif_type_requirement_updated.
  ///
  /// In en, this message translates to:
  /// **'Requirement changed'**
  String get notif_type_requirement_updated;

  /// No description provided for @notif_type_requirement_cancelled.
  ///
  /// In en, this message translates to:
  /// **'Requirement cancelled'**
  String get notif_type_requirement_cancelled;

  /// No description provided for @notif_type_quote_received.
  ///
  /// In en, this message translates to:
  /// **'Quotation received'**
  String get notif_type_quote_received;

  /// No description provided for @notif_type_quote_revised.
  ///
  /// In en, this message translates to:
  /// **'Quotation changed'**
  String get notif_type_quote_revised;

  /// No description provided for @notif_type_quote_withdrawn.
  ///
  /// In en, this message translates to:
  /// **'Quotation withdrawn'**
  String get notif_type_quote_withdrawn;

  /// No description provided for @notif_type_quote_not_selected.
  ///
  /// In en, this message translates to:
  /// **'Quotation not selected'**
  String get notif_type_quote_not_selected;

  /// No description provided for @notif_type_quote_selected.
  ///
  /// In en, this message translates to:
  /// **'Quotation selected'**
  String get notif_type_quote_selected;

  /// No description provided for @notif_type_placement_failed.
  ///
  /// In en, this message translates to:
  /// **'Placement failed'**
  String get notif_type_placement_failed;

  /// No description provided for @notif_type_task_assigned.
  ///
  /// In en, this message translates to:
  /// **'New task for you'**
  String get notif_type_task_assigned;

  /// No description provided for @notif_type_task_reassigned.
  ///
  /// In en, this message translates to:
  /// **'Task moved'**
  String get notif_type_task_reassigned;

  /// No description provided for @notif_type_task_ack_overdue.
  ///
  /// In en, this message translates to:
  /// **'Task not acknowledged'**
  String get notif_type_task_ack_overdue;

  /// No description provided for @notif_type_escalation_raised.
  ///
  /// In en, this message translates to:
  /// **'Escalated to you'**
  String get notif_type_escalation_raised;

  /// No description provided for @notif_type_escalation_acknowledged.
  ///
  /// In en, this message translates to:
  /// **'Escalation seen'**
  String get notif_type_escalation_acknowledged;

  /// No description provided for @notif_type_approval_requested.
  ///
  /// In en, this message translates to:
  /// **'Approval needed'**
  String get notif_type_approval_requested;

  /// No description provided for @notif_type_approval_decided.
  ///
  /// In en, this message translates to:
  /// **'Approval decided'**
  String get notif_type_approval_decided;

  /// No description provided for @notif_type_wa_reply_overdue.
  ///
  /// In en, this message translates to:
  /// **'WhatsApp reply is late'**
  String get notif_type_wa_reply_overdue;

  /// No description provided for @notif_type_email_assigned.
  ///
  /// In en, this message translates to:
  /// **'Email assigned to you'**
  String get notif_type_email_assigned;

  /// No description provided for @notif_type_summary_daily.
  ///
  /// In en, this message translates to:
  /// **'Daily summary'**
  String get notif_type_summary_daily;

  /// No description provided for @notif_wa_template_blocked_title.
  ///
  /// In en, this message translates to:
  /// **'WhatsApp template blocked'**
  String get notif_wa_template_blocked_title;

  /// No description provided for @notif_wa_template_blocked_body.
  ///
  /// In en, this message translates to:
  /// **'Template {template} is {status}. Only approved templates can be sent.'**
  String notif_wa_template_blocked_body(String template, String status);

  /// No description provided for @notif_wa_template_variable_missing_title.
  ///
  /// In en, this message translates to:
  /// **'WhatsApp message blocked'**
  String get notif_wa_template_variable_missing_title;

  /// No description provided for @notif_wa_template_variable_missing_body.
  ///
  /// In en, this message translates to:
  /// **'Template {template} needs a value for {variable}.'**
  String notif_wa_template_variable_missing_body(
    String template,
    String variable,
  );

  /// No description provided for @notif_wa_template_status_title.
  ///
  /// In en, this message translates to:
  /// **'WhatsApp template update'**
  String get notif_wa_template_status_title;

  /// No description provided for @notif_wa_template_status_body.
  ///
  /// In en, this message translates to:
  /// **'Template {code} ({language}) is now {status}.'**
  String notif_wa_template_status_body(
    String code,
    String language,
    String status,
  );

  /// No description provided for @notif_wa_template_category_title.
  ///
  /// In en, this message translates to:
  /// **'WhatsApp template category changed'**
  String get notif_wa_template_category_title;

  /// No description provided for @notif_wa_template_category_body.
  ///
  /// In en, this message translates to:
  /// **'Template {code} ({language}) is now {category}. Check the message cost.'**
  String notif_wa_template_category_body(
    String code,
    String language,
    String category,
  );

  /// No description provided for @notif_wa_quality_title.
  ///
  /// In en, this message translates to:
  /// **'WhatsApp number quality: {rating}'**
  String notif_wa_quality_title(String rating);

  /// No description provided for @notif_wa_quality_body.
  ///
  /// In en, this message translates to:
  /// **'The quality rating of the WhatsApp number is {rating}. Review message volume and opt-outs.'**
  String notif_wa_quality_body(String rating);

  /// No description provided for @notif_wa_budget_80_title.
  ///
  /// In en, this message translates to:
  /// **'WhatsApp budget 80% used'**
  String get notif_wa_budget_80_title;

  /// No description provided for @notif_wa_budget_100_title.
  ///
  /// In en, this message translates to:
  /// **'WhatsApp budget fully used'**
  String get notif_wa_budget_100_title;

  /// No description provided for @notif_wa_budget_body.
  ///
  /// In en, this message translates to:
  /// **'{month}: spend has reached {percent}% of the monthly budget.'**
  String notif_wa_budget_body(String month, String percent);

  /// No description provided for @notif_wa_account_title.
  ///
  /// In en, this message translates to:
  /// **'WhatsApp account update'**
  String get notif_wa_account_title;

  /// No description provided for @notif_wa_account_body.
  ///
  /// In en, this message translates to:
  /// **'Meta reported: {event}.'**
  String notif_wa_account_body(String event);

  /// No description provided for @notif_wa_message_assigned_title.
  ///
  /// In en, this message translates to:
  /// **'New WhatsApp message'**
  String get notif_wa_message_assigned_title;

  /// No description provided for @notif_wa_message_assigned_body.
  ///
  /// In en, this message translates to:
  /// **'A WhatsApp conversation is assigned to you.'**
  String get notif_wa_message_assigned_body;

  /// No description provided for @notif_wa_conversation_assigned_title.
  ///
  /// In en, this message translates to:
  /// **'WhatsApp conversation assigned to you'**
  String get notif_wa_conversation_assigned_title;

  /// No description provided for @notif_wa_conversation_assigned_body.
  ///
  /// In en, this message translates to:
  /// **'Open the inbox to reply.'**
  String get notif_wa_conversation_assigned_body;

  /// No description provided for @notif_message_failed_title.
  ///
  /// In en, this message translates to:
  /// **'Message not delivered'**
  String get notif_message_failed_title;

  /// No description provided for @notif_message_failed_body.
  ///
  /// In en, this message translates to:
  /// **'A message you sent could not be delivered (code {code}).'**
  String notif_message_failed_body(String code);

  /// No description provided for @translate_to_hindi.
  ///
  /// In en, this message translates to:
  /// **'Translate to Hindi'**
  String get translate_to_hindi;

  /// No description provided for @translate_to_english.
  ///
  /// In en, this message translates to:
  /// **'Translate to English'**
  String get translate_to_english;

  /// No description provided for @translate_hide.
  ///
  /// In en, this message translates to:
  /// **'Hide translation'**
  String get translate_hide;

  /// No description provided for @translate_suggestion.
  ///
  /// In en, this message translates to:
  /// **'Translation (a suggestion, please check)'**
  String get translate_suggestion;

  /// No description provided for @kpi_title.
  ///
  /// In en, this message translates to:
  /// **'Key figures'**
  String get kpi_title;

  /// No description provided for @kpi_period.
  ///
  /// In en, this message translates to:
  /// **'Figures from {from} to {to}'**
  String kpi_period(String from, String to);

  /// No description provided for @kpi_open_enquiries.
  ///
  /// In en, this message translates to:
  /// **'Open enquiries'**
  String get kpi_open_enquiries;

  /// No description provided for @kpi_open_placements.
  ///
  /// In en, this message translates to:
  /// **'Open placements'**
  String get kpi_open_placements;

  /// No description provided for @kpi_enquiries_received.
  ///
  /// In en, this message translates to:
  /// **'Enquiries received'**
  String get kpi_enquiries_received;

  /// No description provided for @kpi_enquiry_conversion.
  ///
  /// In en, this message translates to:
  /// **'Enquiries turned into business'**
  String get kpi_enquiry_conversion;

  /// No description provided for @kpi_placement_success.
  ///
  /// In en, this message translates to:
  /// **'Placements done'**
  String get kpi_placement_success;

  /// No description provided for @kpi_pct.
  ///
  /// In en, this message translates to:
  /// **'{value}%'**
  String kpi_pct(String value);

  /// No description provided for @kpi_on_target.
  ///
  /// In en, this message translates to:
  /// **'On target'**
  String get kpi_on_target;

  /// No description provided for @kpi_below_target.
  ///
  /// In en, this message translates to:
  /// **'Below target'**
  String get kpi_below_target;

  /// No description provided for @funnel_enquiry_title.
  ///
  /// In en, this message translates to:
  /// **'Enquiries funnel'**
  String get funnel_enquiry_title;

  /// No description provided for @funnel_placement_title.
  ///
  /// In en, this message translates to:
  /// **'Placements funnel'**
  String get funnel_placement_title;

  /// No description provided for @funnel_received.
  ///
  /// In en, this message translates to:
  /// **'Received'**
  String get funnel_received;

  /// No description provided for @funnel_good_rate.
  ///
  /// In en, this message translates to:
  /// **'Good rate found'**
  String get funnel_good_rate;

  /// No description provided for @funnel_rate_in_time.
  ///
  /// In en, this message translates to:
  /// **'Rate sent in time'**
  String get funnel_rate_in_time;

  /// No description provided for @funnel_rate_not_updated.
  ///
  /// In en, this message translates to:
  /// **'Rate not updated'**
  String get funnel_rate_not_updated;

  /// No description provided for @funnel_converted.
  ///
  /// In en, this message translates to:
  /// **'Turned into business'**
  String get funnel_converted;

  /// No description provided for @funnel_requested.
  ///
  /// In en, this message translates to:
  /// **'Requested'**
  String get funnel_requested;

  /// No description provided for @funnel_placed.
  ///
  /// In en, this message translates to:
  /// **'Placed'**
  String get funnel_placed;

  /// No description provided for @funnel_partial.
  ///
  /// In en, this message translates to:
  /// **'Partly placed'**
  String get funnel_partial;

  /// No description provided for @funnel_failed.
  ///
  /// In en, this message translates to:
  /// **'Failed'**
  String get funnel_failed;

  /// No description provided for @funnel_open.
  ///
  /// In en, this message translates to:
  /// **'Still open'**
  String get funnel_open;

  /// No description provided for @red_title.
  ///
  /// In en, this message translates to:
  /// **'Needs attention now'**
  String get red_title;

  /// No description provided for @red_escalations.
  ///
  /// In en, this message translates to:
  /// **'Escalated to level 2'**
  String get red_escalations;

  /// No description provided for @red_rate_not_updated.
  ///
  /// In en, this message translates to:
  /// **'Rate not updated'**
  String get red_rate_not_updated;

  /// No description provided for @red_overdue_placements.
  ///
  /// In en, this message translates to:
  /// **'Placements past the deadline'**
  String get red_overdue_placements;

  /// No description provided for @red_other.
  ///
  /// In en, this message translates to:
  /// **'Needs attention'**
  String get red_other;

  /// No description provided for @red_none.
  ///
  /// In en, this message translates to:
  /// **'Nothing is late. All good.'**
  String get red_none;

  /// No description provided for @red_more.
  ///
  /// In en, this message translates to:
  /// **'{count} more'**
  String red_more(int count);

  /// No description provided for @red_since.
  ///
  /// In en, this message translates to:
  /// **'Waiting since {time}'**
  String red_since(String time);

  /// No description provided for @briefing_title.
  ///
  /// In en, this message translates to:
  /// **'Today\'s briefing'**
  String get briefing_title;

  /// No description provided for @briefing_offline.
  ///
  /// In en, this message translates to:
  /// **'You are offline and no saved briefing is on this phone. It will load when you are online.'**
  String get briefing_offline;

  /// No description provided for @briefing_unavailable.
  ///
  /// In en, this message translates to:
  /// **'The briefing is not available right now. The figures below are still up to date.'**
  String get briefing_unavailable;

  /// No description provided for @briefing_not_ready.
  ///
  /// In en, this message translates to:
  /// **'Today\'s briefing is not ready yet.'**
  String get briefing_not_ready;

  /// No description provided for @briefing_source_ai.
  ///
  /// In en, this message translates to:
  /// **'Written with AI from the figures. Please check.'**
  String get briefing_source_ai;

  /// No description provided for @briefing_source_plain.
  ///
  /// In en, this message translates to:
  /// **'A plain list of today\'s figures.'**
  String get briefing_source_plain;

  /// No description provided for @briefing_read_all.
  ///
  /// In en, this message translates to:
  /// **'Read all'**
  String get briefing_read_all;

  /// No description provided for @briefing_show_less.
  ///
  /// In en, this message translates to:
  /// **'Show less'**
  String get briefing_show_less;

  /// No description provided for @email_card_title.
  ///
  /// In en, this message translates to:
  /// **'Unanswered emails'**
  String get email_card_title;

  /// No description provided for @email_unanswered_count.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =0{No unanswered emails} =1{1 email waiting for a reply} other{{count} emails waiting for a reply}}'**
  String email_unanswered_count(int count);

  /// No description provided for @email_overdue.
  ///
  /// In en, this message translates to:
  /// **'Overdue'**
  String get email_overdue;

  /// No description provided for @email_urgent.
  ///
  /// In en, this message translates to:
  /// **'Urgent'**
  String get email_urgent;

  /// No description provided for @email_waiting.
  ///
  /// In en, this message translates to:
  /// **'Waiting for reply'**
  String get email_waiting;

  /// No description provided for @email_reply_due.
  ///
  /// In en, this message translates to:
  /// **'Reply due {time}'**
  String email_reply_due(String time);

  /// No description provided for @email_not_connected_title.
  ///
  /// In en, this message translates to:
  /// **'Email is not connected'**
  String get email_not_connected_title;

  /// No description provided for @email_not_connected.
  ///
  /// In en, this message translates to:
  /// **'Email is not switched on yet. Everything else works. Ask your administrator to connect the mailbox.'**
  String get email_not_connected;

  /// No description provided for @email_list_title.
  ///
  /// In en, this message translates to:
  /// **'Unanswered emails'**
  String get email_list_title;

  /// No description provided for @email_filter_all.
  ///
  /// In en, this message translates to:
  /// **'All'**
  String get email_filter_all;

  /// No description provided for @email_empty_title.
  ///
  /// In en, this message translates to:
  /// **'No emails waiting'**
  String get email_empty_title;

  /// No description provided for @email_empty_body.
  ///
  /// In en, this message translates to:
  /// **'Every email has a reply.'**
  String get email_empty_body;

  /// No description provided for @email_thread_title.
  ///
  /// In en, this message translates to:
  /// **'Email summary'**
  String get email_thread_title;

  /// No description provided for @email_owner.
  ///
  /// In en, this message translates to:
  /// **'Owner: {name}'**
  String email_owner(String name);

  /// No description provided for @email_message_count.
  ///
  /// In en, this message translates to:
  /// **'{count} messages in this thread'**
  String email_message_count(String count);

  /// No description provided for @email_summary_title.
  ///
  /// In en, this message translates to:
  /// **'Summary'**
  String get email_summary_title;

  /// No description provided for @email_summary_note.
  ///
  /// In en, this message translates to:
  /// **'Written by AI. A suggestion, please check.'**
  String get email_summary_note;

  /// No description provided for @email_summary_none.
  ///
  /// In en, this message translates to:
  /// **'No summary yet. Tap the button to get one.'**
  String get email_summary_none;

  /// No description provided for @email_summarise.
  ///
  /// In en, this message translates to:
  /// **'Summarise this email'**
  String get email_summarise;

  /// No description provided for @email_summarise_again.
  ///
  /// In en, this message translates to:
  /// **'Summarise again'**
  String get email_summarise_again;

  /// No description provided for @email_last_message.
  ///
  /// In en, this message translates to:
  /// **'Latest message'**
  String get email_last_message;

  /// No description provided for @email_reply_on_web.
  ///
  /// In en, this message translates to:
  /// **'To reply or assign, use the web portal.'**
  String get email_reply_on_web;

  /// No description provided for @finder_title.
  ///
  /// In en, this message translates to:
  /// **'Vendor finder'**
  String get finder_title;

  /// No description provided for @finder_route.
  ///
  /// In en, this message translates to:
  /// **'Route'**
  String get finder_route;

  /// No description provided for @finder_period_this_month.
  ///
  /// In en, this message translates to:
  /// **'This month'**
  String get finder_period_this_month;

  /// No description provided for @finder_period_months.
  ///
  /// In en, this message translates to:
  /// **'{count} months'**
  String finder_period_months(int count);

  /// No description provided for @finder_start_title.
  ///
  /// In en, this message translates to:
  /// **'Choose a route and vehicle'**
  String get finder_start_title;

  /// No description provided for @finder_start_body.
  ///
  /// In en, this message translates to:
  /// **'Past vendors will be listed, cheapest first.'**
  String get finder_start_body;

  /// No description provided for @finder_empty_title.
  ///
  /// In en, this message translates to:
  /// **'No vendors with history'**
  String get finder_empty_title;

  /// No description provided for @finder_empty_body.
  ///
  /// In en, this message translates to:
  /// **'Try a longer period, or find vendors from the requirement.'**
  String get finder_empty_body;

  /// No description provided for @finder_lowest.
  ///
  /// In en, this message translates to:
  /// **'Lowest'**
  String get finder_lowest;

  /// No description provided for @finder_average.
  ///
  /// In en, this message translates to:
  /// **'Average'**
  String get finder_average;

  /// No description provided for @finder_last.
  ///
  /// In en, this message translates to:
  /// **'Last'**
  String get finder_last;

  /// No description provided for @finder_trips.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{1 trip} other{{count} trips}}'**
  String finder_trips(int count);

  /// No description provided for @finder_last_trip.
  ///
  /// In en, this message translates to:
  /// **'Last trip {date}'**
  String finder_last_trip(String date);

  /// No description provided for @finder_score.
  ///
  /// In en, this message translates to:
  /// **'Score {score}'**
  String finder_score(int score);

  /// No description provided for @finder_nearby.
  ///
  /// In en, this message translates to:
  /// **'Nearby route'**
  String get finder_nearby;

  /// No description provided for @finder_nearby_via.
  ///
  /// In en, this message translates to:
  /// **'Nearby route: {route}'**
  String finder_nearby_via(String route);

  /// No description provided for @finder_low_sample.
  ///
  /// In en, this message translates to:
  /// **'Few trips, treat with care'**
  String get finder_low_sample;

  /// No description provided for @finder_call.
  ///
  /// In en, this message translates to:
  /// **'Call'**
  String get finder_call;

  /// No description provided for @finder_whatsapp.
  ///
  /// In en, this message translates to:
  /// **'WhatsApp'**
  String get finder_whatsapp;

  /// No description provided for @finder_no_phone.
  ///
  /// In en, this message translates to:
  /// **'No phone number saved for this vendor.'**
  String get finder_no_phone;

  /// No description provided for @finder_wa_opted_out.
  ///
  /// In en, this message translates to:
  /// **'This vendor has stopped WhatsApp messages.'**
  String get finder_wa_opted_out;

  /// No description provided for @finder_wa_no_number.
  ///
  /// In en, this message translates to:
  /// **'No WhatsApp number saved for this vendor.'**
  String get finder_wa_no_number;

  /// No description provided for @finder_no_number.
  ///
  /// In en, this message translates to:
  /// **'No number to open for this vendor.'**
  String get finder_no_number;

  /// No description provided for @finder_cannot_open.
  ///
  /// In en, this message translates to:
  /// **'Could not open the phone or WhatsApp on this device.'**
  String get finder_cannot_open;

  /// No description provided for @finder_needs_internet.
  ///
  /// In en, this message translates to:
  /// **'You need internet to call from here. Every call is recorded.'**
  String get finder_needs_internet;

  /// No description provided for @outbox_title.
  ///
  /// In en, this message translates to:
  /// **'Unsent items'**
  String get outbox_title;

  /// No description provided for @outbox_empty_title.
  ///
  /// In en, this message translates to:
  /// **'Everything is sent'**
  String get outbox_empty_title;

  /// No description provided for @outbox_empty_body.
  ///
  /// In en, this message translates to:
  /// **'Nothing is waiting on this phone.'**
  String get outbox_empty_body;

  /// No description provided for @outbox_send_now.
  ///
  /// In en, this message translates to:
  /// **'Send now'**
  String get outbox_send_now;

  /// No description provided for @outbox_discard.
  ///
  /// In en, this message translates to:
  /// **'Discard'**
  String get outbox_discard;

  /// No description provided for @outbox_discard_title.
  ///
  /// In en, this message translates to:
  /// **'Discard this item?'**
  String get outbox_discard_title;

  /// No description provided for @outbox_discard_body.
  ///
  /// In en, this message translates to:
  /// **'It will not be sent. This cannot be undone.'**
  String get outbox_discard_body;

  /// No description provided for @outbox_waiting_title.
  ///
  /// In en, this message translates to:
  /// **'Not sent - will send when online'**
  String get outbox_waiting_title;

  /// No description provided for @outbox_waiting_offline.
  ///
  /// In en, this message translates to:
  /// **'There is no internet. It will be sent by itself, only once.'**
  String get outbox_waiting_offline;

  /// No description provided for @outbox_failed_title.
  ///
  /// In en, this message translates to:
  /// **'Could not send'**
  String get outbox_failed_title;

  /// No description provided for @outbox_failed_generic.
  ///
  /// In en, this message translates to:
  /// **'The server did not accept it. Tap Try again.'**
  String get outbox_failed_generic;

  /// No description provided for @outbox_conflict_title.
  ///
  /// In en, this message translates to:
  /// **'Closed before it could be sent'**
  String get outbox_conflict_title;

  /// No description provided for @outbox_kind_quote.
  ///
  /// In en, this message translates to:
  /// **'Quote'**
  String get outbox_kind_quote;

  /// No description provided for @outbox_kind_quote_change.
  ///
  /// In en, this message translates to:
  /// **'Quote change'**
  String get outbox_kind_quote_change;

  /// No description provided for @outbox_kind_quote_withdraw.
  ///
  /// In en, this message translates to:
  /// **'Quote withdrawn'**
  String get outbox_kind_quote_withdraw;

  /// No description provided for @outbox_kind_quote_decline.
  ///
  /// In en, this message translates to:
  /// **'Quote declined'**
  String get outbox_kind_quote_decline;

  /// No description provided for @outbox_kind_task_ack.
  ///
  /// In en, this message translates to:
  /// **'Task acknowledged'**
  String get outbox_kind_task_ack;

  /// No description provided for @outbox_kind_task_escalate.
  ///
  /// In en, this message translates to:
  /// **'Task escalated'**
  String get outbox_kind_task_escalate;

  /// No description provided for @outbox_kind_fleet.
  ///
  /// In en, this message translates to:
  /// **'Vehicle status'**
  String get outbox_kind_fleet;

  /// No description provided for @outbox_kind_availability.
  ///
  /// In en, this message translates to:
  /// **'Vehicle availability'**
  String get outbox_kind_availability;

  /// No description provided for @outbox_kind_wa_reply.
  ///
  /// In en, this message translates to:
  /// **'WhatsApp reply'**
  String get outbox_kind_wa_reply;

  /// No description provided for @outbox_kind_enquiry.
  ///
  /// In en, this message translates to:
  /// **'Enquiry'**
  String get outbox_kind_enquiry;

  /// No description provided for @outbox_kind_language.
  ///
  /// In en, this message translates to:
  /// **'Language setting'**
  String get outbox_kind_language;

  /// No description provided for @outbox_kind_other.
  ///
  /// In en, this message translates to:
  /// **'Update'**
  String get outbox_kind_other;

  /// No description provided for @note_voice_tooltip.
  ///
  /// In en, this message translates to:
  /// **'Say the note'**
  String get note_voice_tooltip;

  /// No description provided for @note_voice_listening.
  ///
  /// In en, this message translates to:
  /// **'Listening. Say your note.'**
  String get note_voice_listening;

  /// No description provided for @note_voice_heard.
  ///
  /// In en, this message translates to:
  /// **'Heard this. Please check the text.'**
  String get note_voice_heard;

  /// No description provided for @note_voice_not_understood.
  ///
  /// In en, this message translates to:
  /// **'Could not hear anything. Speak again or type.'**
  String get note_voice_not_understood;

  /// No description provided for @note_voice_unavailable.
  ///
  /// In en, this message translates to:
  /// **'Voice is not available on this phone. Please type.'**
  String get note_voice_unavailable;

  /// No description provided for @score_title.
  ///
  /// In en, this message translates to:
  /// **'My score'**
  String get score_title;

  /// No description provided for @score_this_month.
  ///
  /// In en, this message translates to:
  /// **'This month'**
  String get score_this_month;

  /// No description provided for @score_out_of.
  ///
  /// In en, this message translates to:
  /// **'out of 100'**
  String get score_out_of;

  /// No description provided for @score_rank_label.
  ///
  /// In en, this message translates to:
  /// **'Your rank'**
  String get score_rank_label;

  /// No description provided for @score_rank_value.
  ///
  /// In en, this message translates to:
  /// **'Rank {rank}'**
  String score_rank_value(int rank);

  /// No description provided for @score_not_ranked.
  ///
  /// In en, this message translates to:
  /// **'Not ranked yet'**
  String get score_not_ranked;

  /// No description provided for @score_not_ranked_hint.
  ///
  /// In en, this message translates to:
  /// **'Your rank appears after enough trips this month.'**
  String get score_not_ranked_hint;

  /// No description provided for @score_speed_title.
  ///
  /// In en, this message translates to:
  /// **'Quote speed'**
  String get score_speed_title;

  /// No description provided for @score_speed_value.
  ///
  /// In en, this message translates to:
  /// **'You usually reply in {time}'**
  String score_speed_value(String time);

  /// No description provided for @score_speed_none.
  ///
  /// In en, this message translates to:
  /// **'No quotes sent yet this month'**
  String get score_speed_none;

  /// No description provided for @score_time_sec.
  ///
  /// In en, this message translates to:
  /// **'{n} sec'**
  String score_time_sec(int n);

  /// No description provided for @score_time_min.
  ///
  /// In en, this message translates to:
  /// **'{n} min'**
  String score_time_min(int n);

  /// No description provided for @score_time_hr.
  ///
  /// In en, this message translates to:
  /// **'{h} hr {m} min'**
  String score_time_hr(int h, int m);

  /// No description provided for @score_quoted_label.
  ///
  /// In en, this message translates to:
  /// **'Requirements you quoted'**
  String get score_quoted_label;

  /// No description provided for @score_reliability_label.
  ///
  /// In en, this message translates to:
  /// **'Trips delivered as promised'**
  String get score_reliability_label;

  /// No description provided for @score_trips_label.
  ///
  /// In en, this message translates to:
  /// **'Trips this month'**
  String get score_trips_label;

  /// No description provided for @score_percent.
  ///
  /// In en, this message translates to:
  /// **'{pct}%'**
  String score_percent(String pct);

  /// No description provided for @score_not_available.
  ///
  /// In en, this message translates to:
  /// **'Not available yet'**
  String get score_not_available;

  /// No description provided for @score_updated.
  ///
  /// In en, this message translates to:
  /// **'Updated {time}'**
  String score_updated(String time);

  /// No description provided for @score_tip.
  ///
  /// In en, this message translates to:
  /// **'Quote quickly and deliver on time to climb the ranking.'**
  String get score_tip;

  /// No description provided for @score_see_leaderboard.
  ///
  /// In en, this message translates to:
  /// **'Top 10 brokers'**
  String get score_see_leaderboard;

  /// No description provided for @leaderboard_title.
  ///
  /// In en, this message translates to:
  /// **'Leaderboard'**
  String get leaderboard_title;

  /// No description provided for @leaderboard_month.
  ///
  /// In en, this message translates to:
  /// **'Month: {month}'**
  String leaderboard_month(String month);

  /// No description provided for @leaderboard_you.
  ///
  /// In en, this message translates to:
  /// **'You'**
  String get leaderboard_you;

  /// No description provided for @leaderboard_own_ranked.
  ///
  /// In en, this message translates to:
  /// **'Your rank this month: {rank}'**
  String leaderboard_own_ranked(int rank);

  /// No description provided for @leaderboard_own_not_ranked.
  ///
  /// In en, this message translates to:
  /// **'Not ranked yet. You have {trips} trips; {min} are needed.'**
  String leaderboard_own_not_ranked(int trips, int min);

  /// No description provided for @leaderboard_trips.
  ///
  /// In en, this message translates to:
  /// **'{n} trips'**
  String leaderboard_trips(int n);

  /// No description provided for @leaderboard_points.
  ///
  /// In en, this message translates to:
  /// **'{score} points'**
  String leaderboard_points(String score);

  /// No description provided for @leaderboard_empty_title.
  ///
  /// In en, this message translates to:
  /// **'No ranking yet'**
  String get leaderboard_empty_title;

  /// No description provided for @leaderboard_empty_body.
  ///
  /// In en, this message translates to:
  /// **'The ranking appears once the month is over.'**
  String get leaderboard_empty_body;

  /// No description provided for @leaderboard_not_ranked_count.
  ///
  /// In en, this message translates to:
  /// **'{n} more brokers are not ranked yet (too few trips).'**
  String leaderboard_not_ranked_count(int n);

  /// No description provided for @ann_title.
  ///
  /// In en, this message translates to:
  /// **'Announcements'**
  String get ann_title;

  /// No description provided for @ann_new_count.
  ///
  /// In en, this message translates to:
  /// **'{n} new'**
  String ann_new_count(int n);

  /// No description provided for @ann_new.
  ///
  /// In en, this message translates to:
  /// **'New'**
  String get ann_new;

  /// No description provided for @ann_read.
  ///
  /// In en, this message translates to:
  /// **'Read'**
  String get ann_read;

  /// No description provided for @ann_must_read.
  ///
  /// In en, this message translates to:
  /// **'Please read'**
  String get ann_must_read;

  /// No description provided for @ann_has_attachment.
  ///
  /// In en, this message translates to:
  /// **'Has an attachment'**
  String get ann_has_attachment;

  /// No description provided for @ann_attachment_note.
  ///
  /// In en, this message translates to:
  /// **'This message has an attachment. Ask ATOL or open the web portal to see it.'**
  String get ann_attachment_note;

  /// No description provided for @ann_empty_title.
  ///
  /// In en, this message translates to:
  /// **'No announcements'**
  String get ann_empty_title;

  /// No description provided for @ann_empty_body.
  ///
  /// In en, this message translates to:
  /// **'Messages from ATOL will appear here.'**
  String get ann_empty_body;

  /// No description provided for @ann_detail_title.
  ///
  /// In en, this message translates to:
  /// **'Announcement'**
  String get ann_detail_title;

  /// No description provided for @ann_open.
  ///
  /// In en, this message translates to:
  /// **'Open'**
  String get ann_open;

  /// No description provided for @ann_mark_read_saved.
  ///
  /// In en, this message translates to:
  /// **'Marked as read. It will be sent when you are online.'**
  String get ann_mark_read_saved;

  /// No description provided for @ann_not_saved_offline.
  ///
  /// In en, this message translates to:
  /// **'Not opened yet. Connect to the internet to read this message.'**
  String get ann_not_saved_offline;

  /// No description provided for @outbox_kind_announcement_read.
  ///
  /// In en, this message translates to:
  /// **'Announcement read'**
  String get outbox_kind_announcement_read;

  /// No description provided for @help_title.
  ///
  /// In en, this message translates to:
  /// **'Help'**
  String get help_title;

  /// No description provided for @help_show_tour.
  ///
  /// In en, this message translates to:
  /// **'Show the tour again'**
  String get help_show_tour;

  /// No description provided for @help_call_helpdesk.
  ///
  /// In en, this message translates to:
  /// **'Call helpdesk'**
  String get help_call_helpdesk;

  /// No description provided for @help_no_helpdesk.
  ///
  /// In en, this message translates to:
  /// **'Helpdesk number is not available.'**
  String get help_no_helpdesk;

  /// No description provided for @help_call_failed.
  ///
  /// In en, this message translates to:
  /// **'Could not open the dialler.'**
  String get help_call_failed;

  /// No description provided for @help_videos_title.
  ///
  /// In en, this message translates to:
  /// **'Help videos'**
  String get help_videos_title;

  /// No description provided for @help_videos_empty_title.
  ///
  /// In en, this message translates to:
  /// **'No videos yet'**
  String get help_videos_empty_title;

  /// No description provided for @help_videos_empty_body.
  ///
  /// In en, this message translates to:
  /// **'Short help videos will appear here.'**
  String get help_videos_empty_body;

  /// No description provided for @help_video_watch.
  ///
  /// In en, this message translates to:
  /// **'Watch'**
  String get help_video_watch;

  /// No description provided for @help_video_needs_internet.
  ///
  /// In en, this message translates to:
  /// **'This video needs internet.'**
  String get help_video_needs_internet;

  /// No description provided for @help_video_unavailable.
  ///
  /// In en, this message translates to:
  /// **'This video cannot be played in the app yet.'**
  String get help_video_unavailable;

  /// No description provided for @help_tour_unavailable.
  ///
  /// In en, this message translates to:
  /// **'There is no tour right now.'**
  String get help_tour_unavailable;

  /// No description provided for @tour_title.
  ///
  /// In en, this message translates to:
  /// **'Quick tour'**
  String get tour_title;

  /// No description provided for @tour_step_of.
  ///
  /// In en, this message translates to:
  /// **'Step {n} of {total}'**
  String tour_step_of(int n, int total);

  /// No description provided for @tour_next.
  ///
  /// In en, this message translates to:
  /// **'Next'**
  String get tour_next;

  /// No description provided for @tour_skip.
  ///
  /// In en, this message translates to:
  /// **'Skip'**
  String get tour_skip;

  /// No description provided for @tour_done.
  ///
  /// In en, this message translates to:
  /// **'Done'**
  String get tour_done;

  /// No description provided for @map_title.
  ///
  /// In en, this message translates to:
  /// **'Map'**
  String get map_title;

  /// No description provided for @map_not_configured_title.
  ///
  /// In en, this message translates to:
  /// **'Map is not switched on yet'**
  String get map_not_configured_title;

  /// No description provided for @map_not_configured_body.
  ///
  /// In en, this message translates to:
  /// **'Showing a list instead. Tap a job to see your own vehicles and vendors near the pick-up.'**
  String get map_not_configured_body;

  /// No description provided for @map_empty_title.
  ///
  /// In en, this message translates to:
  /// **'Nothing on the map'**
  String get map_empty_title;

  /// No description provided for @map_empty_body.
  ///
  /// In en, this message translates to:
  /// **'Open enquiries and placements with a known route appear here.'**
  String get map_empty_body;

  /// No description provided for @map_not_on_map.
  ///
  /// In en, this message translates to:
  /// **'{n} without a location'**
  String map_not_on_map(int n);

  /// No description provided for @map_kind_enquiry.
  ///
  /// In en, this message translates to:
  /// **'Enquiry'**
  String get map_kind_enquiry;

  /// No description provided for @map_kind_placement.
  ///
  /// In en, this message translates to:
  /// **'Placement'**
  String get map_kind_placement;

  /// No description provided for @nearby_title.
  ///
  /// In en, this message translates to:
  /// **'Near the pick-up'**
  String get nearby_title;

  /// No description provided for @nearby_pickup.
  ///
  /// In en, this message translates to:
  /// **'Pick-up: {place}'**
  String nearby_pickup(String place);

  /// No description provided for @nearby_own_title.
  ///
  /// In en, this message translates to:
  /// **'Own vehicles at {place}'**
  String nearby_own_title(String place);

  /// No description provided for @nearby_own_empty.
  ///
  /// In en, this message translates to:
  /// **'No free own vehicle at {place}.'**
  String nearby_own_empty(String place);

  /// No description provided for @nearby_vendors_title.
  ///
  /// In en, this message translates to:
  /// **'Nearest vendors'**
  String get nearby_vendors_title;

  /// No description provided for @nearby_vendors_empty.
  ///
  /// In en, this message translates to:
  /// **'No vendor with a known base location.'**
  String get nearby_vendors_empty;

  /// No description provided for @nearby_km.
  ///
  /// In en, this message translates to:
  /// **'{km} km away'**
  String nearby_km(String km);

  /// No description provided for @nearby_open_maps.
  ///
  /// In en, this message translates to:
  /// **'Open in Maps app'**
  String get nearby_open_maps;

  /// No description provided for @nearby_maps_failed.
  ///
  /// In en, this message translates to:
  /// **'Could not open the Maps app.'**
  String get nearby_maps_failed;

  /// No description provided for @nearby_vendor_type_owner.
  ///
  /// In en, this message translates to:
  /// **'Owner'**
  String get nearby_vendor_type_owner;

  /// No description provided for @nearby_vendor_type_broker.
  ///
  /// In en, this message translates to:
  /// **'Broker'**
  String get nearby_vendor_type_broker;

  /// No description provided for @nearby_vendor_type_both.
  ///
  /// In en, this message translates to:
  /// **'Broker and owner'**
  String get nearby_vendor_type_both;

  /// No description provided for @map_route.
  ///
  /// In en, this message translates to:
  /// **'{from} to {to}'**
  String map_route(String from, String to);

  /// No description provided for @apr_title.
  ///
  /// In en, this message translates to:
  /// **'Approvals'**
  String get apr_title;

  /// No description provided for @apr_empty_title.
  ///
  /// In en, this message translates to:
  /// **'Nothing is waiting for you'**
  String get apr_empty_title;

  /// No description provided for @apr_empty_body.
  ///
  /// In en, this message translates to:
  /// **'New approvals will show up here.'**
  String get apr_empty_body;

  /// No description provided for @apr_capped.
  ///
  /// In en, this message translates to:
  /// **'Showing the newest {count} of each kind. Decide some to see the rest.'**
  String apr_capped(int count);

  /// No description provided for @apr_count.
  ///
  /// In en, this message translates to:
  /// **'{count} waiting for your decision'**
  String apr_count(int count);

  /// No description provided for @apr_waiting_badge.
  ///
  /// In en, this message translates to:
  /// **'{count} waiting'**
  String apr_waiting_badge(int count);

  /// No description provided for @apr_type_vendor.
  ///
  /// In en, this message translates to:
  /// **'New vendor'**
  String get apr_type_vendor;

  /// No description provided for @apr_type_blacklist.
  ///
  /// In en, this message translates to:
  /// **'Blacklist'**
  String get apr_type_blacklist;

  /// No description provided for @apr_type_suspension.
  ///
  /// In en, this message translates to:
  /// **'Suspension'**
  String get apr_type_suspension;

  /// No description provided for @apr_type_lift.
  ///
  /// In en, this message translates to:
  /// **'Lift blacklist'**
  String get apr_type_lift;

  /// No description provided for @apr_requested_by.
  ///
  /// In en, this message translates to:
  /// **'Asked by {name}'**
  String apr_requested_by(String name);

  /// No description provided for @apr_age_today.
  ///
  /// In en, this message translates to:
  /// **'Today'**
  String get apr_age_today;

  /// No description provided for @apr_age_days.
  ///
  /// In en, this message translates to:
  /// **'{days, plural, =1{1 day ago} other{{days} days ago}}'**
  String apr_age_days(int days);

  /// No description provided for @apr_detail_title.
  ///
  /// In en, this message translates to:
  /// **'Decide'**
  String get apr_detail_title;

  /// No description provided for @apr_requested_by_label.
  ///
  /// In en, this message translates to:
  /// **'Asked by'**
  String get apr_requested_by_label;

  /// No description provided for @apr_requested_on.
  ///
  /// In en, this message translates to:
  /// **'Asked on'**
  String get apr_requested_on;

  /// No description provided for @apr_note_label.
  ///
  /// In en, this message translates to:
  /// **'Note'**
  String get apr_note_label;

  /// No description provided for @apr_approve.
  ///
  /// In en, this message translates to:
  /// **'Approve'**
  String get apr_approve;

  /// No description provided for @apr_reject.
  ///
  /// In en, this message translates to:
  /// **'Reject'**
  String get apr_reject;

  /// No description provided for @apr_confirm_title.
  ///
  /// In en, this message translates to:
  /// **'Approve this?'**
  String get apr_confirm_title;

  /// No description provided for @apr_confirm_body.
  ///
  /// In en, this message translates to:
  /// **'{type}: {name}'**
  String apr_confirm_body(String type, String name);

  /// No description provided for @apr_confirm_yes.
  ///
  /// In en, this message translates to:
  /// **'Yes, approve'**
  String get apr_confirm_yes;

  /// No description provided for @apr_reject_title.
  ///
  /// In en, this message translates to:
  /// **'Why are you rejecting?'**
  String get apr_reject_title;

  /// No description provided for @apr_reason_label.
  ///
  /// In en, this message translates to:
  /// **'Reason'**
  String get apr_reason_label;

  /// No description provided for @apr_reason_required.
  ///
  /// In en, this message translates to:
  /// **'Write the reason (at least 5 letters)'**
  String get apr_reason_required;

  /// No description provided for @apr_approved.
  ///
  /// In en, this message translates to:
  /// **'Approved'**
  String get apr_approved;

  /// No description provided for @apr_rejected.
  ///
  /// In en, this message translates to:
  /// **'Rejected'**
  String get apr_rejected;

  /// No description provided for @apr_needs_connection.
  ///
  /// In en, this message translates to:
  /// **'No internet. Nothing was sent. Try again when you are online.'**
  String get apr_needs_connection;

  /// No description provided for @usr_title.
  ///
  /// In en, this message translates to:
  /// **'Users'**
  String get usr_title;

  /// No description provided for @usr_search_label.
  ///
  /// In en, this message translates to:
  /// **'Search name, mobile or email'**
  String get usr_search_label;

  /// No description provided for @usr_empty_title.
  ///
  /// In en, this message translates to:
  /// **'No users found'**
  String get usr_empty_title;

  /// No description provided for @usr_empty_body.
  ///
  /// In en, this message translates to:
  /// **'Try another name or number.'**
  String get usr_empty_body;

  /// No description provided for @usr_partner.
  ///
  /// In en, this message translates to:
  /// **'Partner'**
  String get usr_partner;

  /// No description provided for @usr_staff.
  ///
  /// In en, this message translates to:
  /// **'Staff'**
  String get usr_staff;

  /// No description provided for @usr_status_active.
  ///
  /// In en, this message translates to:
  /// **'Active'**
  String get usr_status_active;

  /// No description provided for @usr_status_inactive.
  ///
  /// In en, this message translates to:
  /// **'Deactivated'**
  String get usr_status_inactive;

  /// No description provided for @usr_detail_title.
  ///
  /// In en, this message translates to:
  /// **'User'**
  String get usr_detail_title;

  /// No description provided for @usr_kind_label.
  ///
  /// In en, this message translates to:
  /// **'Role'**
  String get usr_kind_label;

  /// No description provided for @usr_mobile_label.
  ///
  /// In en, this message translates to:
  /// **'Mobile number'**
  String get usr_mobile_label;

  /// No description provided for @usr_email_label.
  ///
  /// In en, this message translates to:
  /// **'Email'**
  String get usr_email_label;

  /// No description provided for @usr_deactivate.
  ///
  /// In en, this message translates to:
  /// **'Deactivate'**
  String get usr_deactivate;

  /// No description provided for @usr_deactivate_title.
  ///
  /// In en, this message translates to:
  /// **'Deactivate this user?'**
  String get usr_deactivate_title;

  /// No description provided for @usr_reason_label.
  ///
  /// In en, this message translates to:
  /// **'Reason'**
  String get usr_reason_label;

  /// No description provided for @usr_reason_required.
  ///
  /// In en, this message translates to:
  /// **'Write the reason (at least 5 letters)'**
  String get usr_reason_required;

  /// No description provided for @usr_deactivated.
  ///
  /// In en, this message translates to:
  /// **'User deactivated and logged out everywhere'**
  String get usr_deactivated;

  /// No description provided for @usr_activate.
  ///
  /// In en, this message translates to:
  /// **'Activate'**
  String get usr_activate;

  /// No description provided for @usr_activate_title.
  ///
  /// In en, this message translates to:
  /// **'Activate this user?'**
  String get usr_activate_title;

  /// No description provided for @usr_activate_body.
  ///
  /// In en, this message translates to:
  /// **'{name} will be able to sign in again.'**
  String usr_activate_body(String name);

  /// No description provided for @usr_activated.
  ///
  /// In en, this message translates to:
  /// **'User activated'**
  String get usr_activated;

  /// No description provided for @usr_reset_access.
  ///
  /// In en, this message translates to:
  /// **'Reset access'**
  String get usr_reset_access;

  /// No description provided for @usr_reset_access_title.
  ///
  /// In en, this message translates to:
  /// **'Reset access?'**
  String get usr_reset_access_title;

  /// No description provided for @usr_reset_access_body.
  ///
  /// In en, this message translates to:
  /// **'{name} will be logged out on every phone and must sign in again.'**
  String usr_reset_access_body(String name);

  /// No description provided for @usr_access_reset_done.
  ///
  /// In en, this message translates to:
  /// **'Logged out everywhere'**
  String get usr_access_reset_done;

  /// No description provided for @usr_reset_device.
  ///
  /// In en, this message translates to:
  /// **'Reset device'**
  String get usr_reset_device;

  /// No description provided for @usr_reset_device_title.
  ///
  /// In en, this message translates to:
  /// **'Reset this partner\'s device?'**
  String get usr_reset_device_title;

  /// No description provided for @usr_reset_device_body.
  ///
  /// In en, this message translates to:
  /// **'{name} is logged out. The next OTP login registers the new phone.'**
  String usr_reset_device_body(String name);

  /// No description provided for @usr_device_reset_done.
  ///
  /// In en, this message translates to:
  /// **'Device reset. The next OTP login registers the new phone.'**
  String get usr_device_reset_done;

  /// No description provided for @usr_devices_title.
  ///
  /// In en, this message translates to:
  /// **'Phones signed in'**
  String get usr_devices_title;

  /// No description provided for @usr_no_devices.
  ///
  /// In en, this message translates to:
  /// **'No phone is signed in.'**
  String get usr_no_devices;

  /// No description provided for @usr_last_seen.
  ///
  /// In en, this message translates to:
  /// **'Last used: {when}'**
  String usr_last_seen(String when);

  /// No description provided for @usr_logout_device.
  ///
  /// In en, this message translates to:
  /// **'Log out this phone'**
  String get usr_logout_device;

  /// No description provided for @usr_logout_device_title.
  ///
  /// In en, this message translates to:
  /// **'Log out this phone?'**
  String get usr_logout_device_title;

  /// No description provided for @usr_logout_device_body.
  ///
  /// In en, this message translates to:
  /// **'{device} will be logged out at once.'**
  String usr_logout_device_body(String device);

  /// No description provided for @usr_device_logged_out.
  ///
  /// In en, this message translates to:
  /// **'Phone logged out'**
  String get usr_device_logged_out;

  /// No description provided for @usr_last_approver.
  ///
  /// In en, this message translates to:
  /// **'This is the last active MD or Director. Access changes need one of them to approve, so keep one active.'**
  String get usr_last_approver;

  /// No description provided for @usr_last_admin.
  ///
  /// In en, this message translates to:
  /// **'This is the last active administrator. Make another administrator first.'**
  String get usr_last_admin;

  /// No description provided for @usr_needs_connection.
  ///
  /// In en, this message translates to:
  /// **'No internet. Nothing was changed.'**
  String get usr_needs_connection;

  /// No description provided for @bio_setting_title.
  ///
  /// In en, this message translates to:
  /// **'Unlock with fingerprint or face'**
  String get bio_setting_title;

  /// No description provided for @bio_setting_body.
  ///
  /// In en, this message translates to:
  /// **'Open the app without typing your password.'**
  String get bio_setting_body;

  /// No description provided for @bio_enable_failed.
  ///
  /// In en, this message translates to:
  /// **'Could not switch on. Check that a fingerprint or face is set up on this phone.'**
  String get bio_enable_failed;

  /// No description provided for @bio_prompt_reason.
  ///
  /// In en, this message translates to:
  /// **'Unlock the ATOL Management app'**
  String get bio_prompt_reason;

  /// No description provided for @bio_lock_title.
  ///
  /// In en, this message translates to:
  /// **'App locked'**
  String get bio_lock_title;

  /// No description provided for @bio_lock_body.
  ///
  /// In en, this message translates to:
  /// **'Use your fingerprint or face to open the app.'**
  String get bio_lock_body;

  /// No description provided for @bio_unlock.
  ///
  /// In en, this message translates to:
  /// **'Unlock'**
  String get bio_unlock;

  /// No description provided for @bio_use_password.
  ///
  /// In en, this message translates to:
  /// **'Use password instead'**
  String get bio_use_password;

  /// No description provided for @bio_tries_left.
  ///
  /// In en, this message translates to:
  /// **'{count, plural, =1{Not recognised. 1 try left.} other{Not recognised. {count} tries left.}}'**
  String bio_tries_left(int count);

  /// No description provided for @bio_failed_notice.
  ///
  /// In en, this message translates to:
  /// **'Fingerprint or face was not recognised 3 times. Sign in with your password.'**
  String get bio_failed_notice;

  /// No description provided for @bio_changed_notice.
  ///
  /// In en, this message translates to:
  /// **'The fingerprints or faces on this phone changed. Sign in with your password once.'**
  String get bio_changed_notice;

  /// No description provided for @fp_link.
  ///
  /// In en, this message translates to:
  /// **'Forgot password?'**
  String get fp_link;

  /// No description provided for @fp_title.
  ///
  /// In en, this message translates to:
  /// **'Forgot password'**
  String get fp_title;

  /// No description provided for @fp_subtitle.
  ///
  /// In en, this message translates to:
  /// **'Enter your email or mobile number. We will send an OTP to your registered mobile number.'**
  String get fp_subtitle;

  /// No description provided for @fp_send_otp.
  ///
  /// In en, this message translates to:
  /// **'Send OTP'**
  String get fp_send_otp;

  /// No description provided for @fp_reset_title.
  ///
  /// In en, this message translates to:
  /// **'New password'**
  String get fp_reset_title;

  /// No description provided for @fp_otp_sent.
  ///
  /// In en, this message translates to:
  /// **'If the account exists, a 6-digit OTP was sent to the registered mobile number.'**
  String get fp_otp_sent;

  /// No description provided for @fp_new_password.
  ///
  /// In en, this message translates to:
  /// **'New password'**
  String get fp_new_password;

  /// No description provided for @fp_confirm_password.
  ///
  /// In en, this message translates to:
  /// **'Confirm new password'**
  String get fp_confirm_password;

  /// No description provided for @fp_password_rule.
  ///
  /// In en, this message translates to:
  /// **'At least 10 characters with a capital letter, a small letter and a digit'**
  String get fp_password_rule;

  /// No description provided for @fp_password_short.
  ///
  /// In en, this message translates to:
  /// **'Use at least 10 characters'**
  String get fp_password_short;

  /// No description provided for @fp_password_long.
  ///
  /// In en, this message translates to:
  /// **'Use at most 128 characters'**
  String get fp_password_long;

  /// No description provided for @fp_password_kinds.
  ///
  /// In en, this message translates to:
  /// **'Add a capital letter, a small letter and a digit'**
  String get fp_password_kinds;

  /// No description provided for @fp_password_mismatch.
  ///
  /// In en, this message translates to:
  /// **'Passwords do not match'**
  String get fp_password_mismatch;

  /// No description provided for @fp_save.
  ///
  /// In en, this message translates to:
  /// **'Save password'**
  String get fp_save;

  /// No description provided for @fp_done.
  ///
  /// In en, this message translates to:
  /// **'Password changed. Sign in with the new password.'**
  String get fp_done;

  /// No description provided for @err_password_change_required.
  ///
  /// In en, this message translates to:
  /// **'Set a new password to continue.'**
  String get err_password_change_required;

  /// No description provided for @cp_title.
  ///
  /// In en, this message translates to:
  /// **'Set a new password'**
  String get cp_title;

  /// No description provided for @cp_body.
  ///
  /// In en, this message translates to:
  /// **'An administrator reset your password. Choose a new password to continue.'**
  String get cp_body;

  /// No description provided for @cp_current.
  ///
  /// In en, this message translates to:
  /// **'Temporary password'**
  String get cp_current;

  /// No description provided for @cp_current_required.
  ///
  /// In en, this message translates to:
  /// **'Enter the temporary password'**
  String get cp_current_required;

  /// No description provided for @cp_save.
  ///
  /// In en, this message translates to:
  /// **'Save password'**
  String get cp_save;

  /// No description provided for @cp_done.
  ///
  /// In en, this message translates to:
  /// **'Password changed.'**
  String get cp_done;

  /// No description provided for @cp_sign_out.
  ///
  /// In en, this message translates to:
  /// **'Sign out'**
  String get cp_sign_out;

  /// No description provided for @task_reassign.
  ///
  /// In en, this message translates to:
  /// **'Give to someone else'**
  String get task_reassign;

  /// No description provided for @task_reassign_title.
  ///
  /// In en, this message translates to:
  /// **'Give this task to'**
  String get task_reassign_title;

  /// No description provided for @task_reassign_search.
  ///
  /// In en, this message translates to:
  /// **'Search a person'**
  String get task_reassign_search;

  /// No description provided for @task_reassign_none.
  ///
  /// In en, this message translates to:
  /// **'No person found'**
  String get task_reassign_none;

  /// No description provided for @task_reassign_reason.
  ///
  /// In en, this message translates to:
  /// **'Reason'**
  String get task_reassign_reason;

  /// No description provided for @task_reassign_reason_required.
  ///
  /// In en, this message translates to:
  /// **'Write the reason (at least 5 letters)'**
  String get task_reassign_reason_required;

  /// No description provided for @task_reassign_pick_required.
  ///
  /// In en, this message translates to:
  /// **'Choose a person'**
  String get task_reassign_pick_required;

  /// No description provided for @task_reassign_confirm.
  ///
  /// In en, this message translates to:
  /// **'Give task'**
  String get task_reassign_confirm;

  /// No description provided for @task_reassigned.
  ///
  /// In en, this message translates to:
  /// **'Task given to {name}'**
  String task_reassigned(String name);

  /// No description provided for @task_reassign_needs_connection.
  ///
  /// In en, this message translates to:
  /// **'No internet. Nothing was sent.'**
  String get task_reassign_needs_connection;

  /// No description provided for @task_call_owner.
  ///
  /// In en, this message translates to:
  /// **'Call the person responsible'**
  String get task_call_owner;

  /// No description provided for @task_call_failed.
  ///
  /// In en, this message translates to:
  /// **'Could not open the phone dialler'**
  String get task_call_failed;

  /// No description provided for @apr_type_extension.
  ///
  /// In en, this message translates to:
  /// **'Deadline extension'**
  String get apr_type_extension;

  /// No description provided for @apr_type_costlier.
  ///
  /// In en, this message translates to:
  /// **'Costlier quote'**
  String get apr_type_costlier;

  /// No description provided for @apr_new_deadline_label.
  ///
  /// In en, this message translates to:
  /// **'New deadline'**
  String get apr_new_deadline_label;

  /// No description provided for @apr_variance_label.
  ///
  /// In en, this message translates to:
  /// **'Above the cheapest quote'**
  String get apr_variance_label;

  /// No description provided for @apr_variance_value.
  ///
  /// In en, this message translates to:
  /// **'{pct}% more'**
  String apr_variance_value(String pct);

  /// No description provided for @err_approval_pending.
  ///
  /// In en, this message translates to:
  /// **'A request for this is already waiting for a decision.'**
  String get err_approval_pending;

  /// No description provided for @notif_approval_approved_title.
  ///
  /// In en, this message translates to:
  /// **'Request approved'**
  String get notif_approval_approved_title;

  /// No description provided for @notif_approval_rejected_title.
  ///
  /// In en, this message translates to:
  /// **'Request rejected'**
  String get notif_approval_rejected_title;

  /// No description provided for @notif_approval_requested_extension.
  ///
  /// In en, this message translates to:
  /// **'Deadline extension for {label} is waiting for your decision.'**
  String notif_approval_requested_extension(String label);

  /// No description provided for @notif_approval_requested_costlier.
  ///
  /// In en, this message translates to:
  /// **'Costlier quote for {label} is waiting for your decision.'**
  String notif_approval_requested_costlier(String label);

  /// No description provided for @notif_approval_decided_extension.
  ///
  /// In en, this message translates to:
  /// **'Deadline extension for {label}.'**
  String notif_approval_decided_extension(String label);

  /// No description provided for @notif_approval_decided_costlier.
  ///
  /// In en, this message translates to:
  /// **'Costlier quote selection for {label}.'**
  String notif_approval_decided_costlier(String label);

  /// No description provided for @notif_vendor_approved_title.
  ///
  /// In en, this message translates to:
  /// **'New vendor approved'**
  String get notif_vendor_approved_title;

  /// No description provided for @notif_vendor_rejected_title.
  ///
  /// In en, this message translates to:
  /// **'New vendor rejected'**
  String get notif_vendor_rejected_title;

  /// No description provided for @notif_vendor_decided_body.
  ///
  /// In en, this message translates to:
  /// **'{firm}. {note}'**
  String notif_vendor_decided_body(String firm, String note);

  /// No description provided for @notif_task_reassign_title.
  ///
  /// In en, this message translates to:
  /// **'Tasks need a new owner'**
  String get notif_task_reassign_title;

  /// No description provided for @notif_task_reassign_body.
  ///
  /// In en, this message translates to:
  /// **'{name} has open tasks that need a new owner: {count} open task(s) must be reassigned.'**
  String notif_task_reassign_body(String name, int count);

  /// No description provided for @notif_enquiry_duplicate_title.
  ///
  /// In en, this message translates to:
  /// **'Possible duplicate of your enquiry'**
  String get notif_enquiry_duplicate_title;

  /// No description provided for @notif_enquiry_duplicate_body.
  ///
  /// In en, this message translates to:
  /// **'{who} posted {number} although it looks like your enquiry {existing}.'**
  String notif_enquiry_duplicate_body(
    String who,
    String number,
    String existing,
  );

  /// No description provided for @notif_type_task_reassign_flagged.
  ///
  /// In en, this message translates to:
  /// **'Tasks need reassigning'**
  String get notif_type_task_reassign_flagged;

  /// No description provided for @notif_type_enquiry_duplicate_override.
  ///
  /// In en, this message translates to:
  /// **'Duplicate enquiry posted'**
  String get notif_type_enquiry_duplicate_override;

  /// No description provided for @usr_reset_password.
  ///
  /// In en, this message translates to:
  /// **'Reset password'**
  String get usr_reset_password;

  /// No description provided for @usr_reset_confirm_title.
  ///
  /// In en, this message translates to:
  /// **'Reset password?'**
  String get usr_reset_confirm_title;

  /// No description provided for @usr_reset_confirm_body.
  ///
  /// In en, this message translates to:
  /// **'{name} will be signed out everywhere and must set a new password at the next sign-in.'**
  String usr_reset_confirm_body(String name);

  /// No description provided for @usr_reset_done_title.
  ///
  /// In en, this message translates to:
  /// **'Temporary password'**
  String get usr_reset_done_title;

  /// No description provided for @usr_reset_done_body.
  ///
  /// In en, this message translates to:
  /// **'Give this password to {name} now. It is shown only once.'**
  String usr_reset_done_body(String name);

  /// No description provided for @usr_reset_copy.
  ///
  /// In en, this message translates to:
  /// **'Copy password'**
  String get usr_reset_copy;

  /// No description provided for @usr_reset_copied.
  ///
  /// In en, this message translates to:
  /// **'Password copied.'**
  String get usr_reset_copied;

  /// No description provided for @usr_reset_done.
  ///
  /// In en, this message translates to:
  /// **'Done'**
  String get usr_reset_done;

  /// No description provided for @enq_copy_offline_note.
  ///
  /// In en, this message translates to:
  /// **'No connection: copied from this phone. Rates and other limits are checked when you send.'**
  String get enq_copy_offline_note;

  /// No description provided for @avail_add.
  ///
  /// In en, this message translates to:
  /// **'Add a vehicle'**
  String get avail_add;

  /// No description provided for @addv_title.
  ///
  /// In en, this message translates to:
  /// **'Add a vehicle'**
  String get addv_title;

  /// No description provided for @addv_type_label.
  ///
  /// In en, this message translates to:
  /// **'Type of vehicle'**
  String get addv_type_label;

  /// No description provided for @addv_type_required.
  ///
  /// In en, this message translates to:
  /// **'Choose the type of vehicle'**
  String get addv_type_required;

  /// No description provided for @addv_checked_note.
  ///
  /// In en, this message translates to:
  /// **'ATOL checks a new vehicle number. You can use the vehicle after that.'**
  String get addv_checked_note;

  /// No description provided for @addv_save.
  ///
  /// In en, this message translates to:
  /// **'Save vehicle'**
  String get addv_save;

  /// No description provided for @addv_saved.
  ///
  /// In en, this message translates to:
  /// **'Vehicle added. ATOL will check the number.'**
  String get addv_saved;

  /// No description provided for @outbox_kind_vehicle_add.
  ///
  /// In en, this message translates to:
  /// **'New vehicle'**
  String get outbox_kind_vehicle_add;

  /// No description provided for @apr_type_change.
  ///
  /// In en, this message translates to:
  /// **'Change request'**
  String get apr_type_change;

  /// No description provided for @apr_kind_role_permissions.
  ///
  /// In en, this message translates to:
  /// **'Role permissions'**
  String get apr_kind_role_permissions;

  /// No description provided for @apr_kind_role_field_groups.
  ///
  /// In en, this message translates to:
  /// **'Role data access'**
  String get apr_kind_role_field_groups;

  /// No description provided for @apr_kind_setting.
  ///
  /// In en, this message translates to:
  /// **'Setting'**
  String get apr_kind_setting;

  /// No description provided for @apr_kind_ai.
  ///
  /// In en, this message translates to:
  /// **'AI settings'**
  String get apr_kind_ai;

  /// No description provided for @apr_kind_targets.
  ///
  /// In en, this message translates to:
  /// **'Funnel targets'**
  String get apr_kind_targets;

  /// No description provided for @apr_change_what.
  ///
  /// In en, this message translates to:
  /// **'What is changing'**
  String get apr_change_what;

  /// No description provided for @apr_change_reason.
  ///
  /// In en, this message translates to:
  /// **'Reason given'**
  String get apr_change_reason;

  /// No description provided for @apr_change_diff_title.
  ///
  /// In en, this message translates to:
  /// **'What will change'**
  String get apr_change_diff_title;

  /// No description provided for @apr_diff_now.
  ///
  /// In en, this message translates to:
  /// **'Now'**
  String get apr_diff_now;

  /// No description provided for @apr_diff_new.
  ///
  /// In en, this message translates to:
  /// **'Will become'**
  String get apr_diff_new;

  /// No description provided for @apr_diff_added.
  ///
  /// In en, this message translates to:
  /// **'Will be added'**
  String get apr_diff_added;

  /// No description provided for @apr_diff_removed.
  ///
  /// In en, this message translates to:
  /// **'Will be removed'**
  String get apr_diff_removed;

  /// No description provided for @apr_value_empty.
  ///
  /// In en, this message translates to:
  /// **'empty'**
  String get apr_value_empty;

  /// No description provided for @apr_value_yes.
  ///
  /// In en, this message translates to:
  /// **'Yes'**
  String get apr_value_yes;

  /// No description provided for @apr_value_no.
  ///
  /// In en, this message translates to:
  /// **'No'**
  String get apr_value_no;

  /// No description provided for @apr_stale_no_change.
  ///
  /// In en, this message translates to:
  /// **'This change is already in place. Nothing is left to approve. You can reject it to close it.'**
  String get apr_stale_no_change;

  /// No description provided for @apr_stale_other.
  ///
  /// In en, this message translates to:
  /// **'This change can no longer be applied. You can only reject it.'**
  String get apr_stale_other;

  /// No description provided for @hist_button.
  ///
  /// In en, this message translates to:
  /// **'See change history'**
  String get hist_button;

  /// No description provided for @hist_title.
  ///
  /// In en, this message translates to:
  /// **'Change history'**
  String get hist_title;

  /// No description provided for @hist_empty_title.
  ///
  /// In en, this message translates to:
  /// **'No changes recorded'**
  String get hist_empty_title;

  /// No description provided for @hist_empty_body.
  ///
  /// In en, this message translates to:
  /// **'Changes to this record will show here.'**
  String get hist_empty_body;

  /// No description provided for @hist_more.
  ///
  /// In en, this message translates to:
  /// **'Show older changes'**
  String get hist_more;

  /// No description provided for @hist_action_create.
  ///
  /// In en, this message translates to:
  /// **'Created'**
  String get hist_action_create;

  /// No description provided for @hist_action_update.
  ///
  /// In en, this message translates to:
  /// **'Changed'**
  String get hist_action_update;

  /// No description provided for @hist_action_delete.
  ///
  /// In en, this message translates to:
  /// **'Removed'**
  String get hist_action_delete;

  /// No description provided for @hist_action_other.
  ///
  /// In en, this message translates to:
  /// **'Updated'**
  String get hist_action_other;

  /// No description provided for @hist_by.
  ///
  /// In en, this message translates to:
  /// **'by {name}'**
  String hist_by(String name);

  /// No description provided for @hist_from_to.
  ///
  /// In en, this message translates to:
  /// **'{before} to {after}'**
  String hist_from_to(String before, String after);

  /// No description provided for @hist_set_to.
  ///
  /// In en, this message translates to:
  /// **'set to {after}'**
  String hist_set_to(String after);

  /// No description provided for @hist_action_approve.
  ///
  /// In en, this message translates to:
  /// **'Approved'**
  String get hist_action_approve;

  /// No description provided for @hist_action_reject.
  ///
  /// In en, this message translates to:
  /// **'Rejected'**
  String get hist_action_reject;

  /// No description provided for @avail_pending_note.
  ///
  /// In en, this message translates to:
  /// **'ATOL will confirm this vehicle first. After that you can tell when it is free.'**
  String get avail_pending_note;

  /// No description provided for @err_vehicle_not_verified.
  ///
  /// In en, this message translates to:
  /// **'This vehicle is waiting for ATOL to confirm it'**
  String get err_vehicle_not_verified;

  /// No description provided for @err_onboarding_branch_required.
  ///
  /// In en, this message translates to:
  /// **'Choose the branch that onboards this vendor'**
  String get err_onboarding_branch_required;

  /// No description provided for @err_no_change.
  ///
  /// In en, this message translates to:
  /// **'This request changes nothing'**
  String get err_no_change;

  /// No description provided for @err_unsupported_entity.
  ///
  /// In en, this message translates to:
  /// **'History is not available for this kind of record'**
  String get err_unsupported_entity;

  /// No description provided for @apr_kind_org_structure.
  ///
  /// In en, this message translates to:
  /// **'Organisation structure'**
  String get apr_kind_org_structure;

  /// No description provided for @apr_kind_org_levels.
  ///
  /// In en, this message translates to:
  /// **'Levels and designations'**
  String get apr_kind_org_levels;

  /// No description provided for @apr_kind_employees.
  ///
  /// In en, this message translates to:
  /// **'Employees'**
  String get apr_kind_employees;

  /// No description provided for @apr_change_operation.
  ///
  /// In en, this message translates to:
  /// **'Operation'**
  String get apr_change_operation;

  /// No description provided for @apr_change_new_only.
  ///
  /// In en, this message translates to:
  /// **'Will be set to'**
  String get apr_change_new_only;

  /// No description provided for @apr_op_zone_create.
  ///
  /// In en, this message translates to:
  /// **'Add a zone'**
  String get apr_op_zone_create;

  /// No description provided for @apr_op_zone_update.
  ///
  /// In en, this message translates to:
  /// **'Change a zone'**
  String get apr_op_zone_update;

  /// No description provided for @apr_op_region_create.
  ///
  /// In en, this message translates to:
  /// **'Add a region'**
  String get apr_op_region_create;

  /// No description provided for @apr_op_region_update.
  ///
  /// In en, this message translates to:
  /// **'Change a region'**
  String get apr_op_region_update;

  /// No description provided for @apr_op_branch_create.
  ///
  /// In en, this message translates to:
  /// **'Add a branch'**
  String get apr_op_branch_create;

  /// No description provided for @apr_op_branch_update.
  ///
  /// In en, this message translates to:
  /// **'Change a branch'**
  String get apr_op_branch_update;

  /// No description provided for @apr_op_branch_working_hours.
  ///
  /// In en, this message translates to:
  /// **'Change branch working hours'**
  String get apr_op_branch_working_hours;

  /// No description provided for @apr_op_branch_coverage.
  ///
  /// In en, this message translates to:
  /// **'Change branch coverage'**
  String get apr_op_branch_coverage;

  /// No description provided for @apr_op_holiday_create.
  ///
  /// In en, this message translates to:
  /// **'Add a holiday'**
  String get apr_op_holiday_create;

  /// No description provided for @apr_op_holiday_remove.
  ///
  /// In en, this message translates to:
  /// **'Remove a holiday'**
  String get apr_op_holiday_remove;

  /// No description provided for @apr_op_level_rename.
  ///
  /// In en, this message translates to:
  /// **'Rename a level'**
  String get apr_op_level_rename;

  /// No description provided for @apr_op_vertical_levels.
  ///
  /// In en, this message translates to:
  /// **'Change the levels of a vertical'**
  String get apr_op_vertical_levels;

  /// No description provided for @apr_op_designation_create.
  ///
  /// In en, this message translates to:
  /// **'Add a designation'**
  String get apr_op_designation_create;

  /// No description provided for @apr_op_designation_update.
  ///
  /// In en, this message translates to:
  /// **'Change a designation'**
  String get apr_op_designation_update;

  /// No description provided for @apr_op_employee_create.
  ///
  /// In en, this message translates to:
  /// **'Add an employee'**
  String get apr_op_employee_create;

  /// No description provided for @apr_op_employee_update.
  ///
  /// In en, this message translates to:
  /// **'Change an employee'**
  String get apr_op_employee_update;

  /// No description provided for @apr_op_employee_deactivate.
  ///
  /// In en, this message translates to:
  /// **'Deactivate an employee'**
  String get apr_op_employee_deactivate;

  /// No description provided for @apr_op_employee_branches.
  ///
  /// In en, this message translates to:
  /// **'Change the branches of an employee'**
  String get apr_op_employee_branches;

  /// No description provided for @apr_kind_role_admin.
  ///
  /// In en, this message translates to:
  /// **'Roles and user roles'**
  String get apr_kind_role_admin;

  /// No description provided for @apr_kind_ladder.
  ///
  /// In en, this message translates to:
  /// **'Escalation ladder'**
  String get apr_kind_ladder;

  /// No description provided for @apr_kind_trend.
  ///
  /// In en, this message translates to:
  /// **'Trend alerts'**
  String get apr_kind_trend;

  /// No description provided for @apr_kind_setting_reset.
  ///
  /// In en, this message translates to:
  /// **'Setting reset'**
  String get apr_kind_setting_reset;

  /// No description provided for @apr_op_role_create.
  ///
  /// In en, this message translates to:
  /// **'Add a role'**
  String get apr_op_role_create;

  /// No description provided for @apr_op_role_update.
  ///
  /// In en, this message translates to:
  /// **'Change a role'**
  String get apr_op_role_update;

  /// No description provided for @apr_op_role_deactivate.
  ///
  /// In en, this message translates to:
  /// **'Deactivate a role'**
  String get apr_op_role_deactivate;

  /// No description provided for @apr_op_user_roles.
  ///
  /// In en, this message translates to:
  /// **'Change the roles of a user'**
  String get apr_op_user_roles;

  /// No description provided for @apr_op_ladder_save.
  ///
  /// In en, this message translates to:
  /// **'Save the escalation ladder'**
  String get apr_op_ladder_save;

  /// No description provided for @apr_op_trend_config.
  ///
  /// In en, this message translates to:
  /// **'Change the trend alert settings'**
  String get apr_op_trend_config;

  /// No description provided for @apr_op_setting_reset.
  ///
  /// In en, this message translates to:
  /// **'Remove a setting override'**
  String get apr_op_setting_reset;

  /// No description provided for @profile_privacy.
  ///
  /// In en, this message translates to:
  /// **'Privacy policy'**
  String get profile_privacy;

  /// No description provided for @profile_privacy_hint.
  ///
  /// In en, this message translates to:
  /// **'Read how we use your details'**
  String get profile_privacy_hint;

  /// No description provided for @profile_privacy_open_failed.
  ///
  /// In en, this message translates to:
  /// **'Could not open the page. Try again later.'**
  String get profile_privacy_open_failed;

  /// No description provided for @profile_delete_account.
  ///
  /// In en, this message translates to:
  /// **'Delete my account'**
  String get profile_delete_account;

  /// No description provided for @profile_delete_account_hint.
  ///
  /// In en, this message translates to:
  /// **'Ask us to remove your details'**
  String get profile_delete_account_hint;

  /// No description provided for @account_delete_title.
  ///
  /// In en, this message translates to:
  /// **'Delete my account'**
  String get account_delete_title;

  /// No description provided for @account_delete_intro.
  ///
  /// In en, this message translates to:
  /// **'If you delete your account:'**
  String get account_delete_intro;

  /// No description provided for @account_delete_point_personal.
  ///
  /// In en, this message translates to:
  /// **'Your personal details are removed within 30 days.'**
  String get account_delete_point_personal;

  /// No description provided for @account_delete_point_business.
  ///
  /// In en, this message translates to:
  /// **'Business records such as quotes, trips and payments are kept for the company\'s accounts.'**
  String get account_delete_point_business;

  /// No description provided for @account_delete_point_logout.
  ///
  /// In en, this message translates to:
  /// **'You are logged out and cannot log in again.'**
  String get account_delete_point_logout;

  /// No description provided for @account_delete_reason_label.
  ///
  /// In en, this message translates to:
  /// **'Reason (optional)'**
  String get account_delete_reason_label;

  /// No description provided for @account_delete_reason_hint.
  ///
  /// In en, this message translates to:
  /// **'Tell us why you are leaving'**
  String get account_delete_reason_hint;

  /// No description provided for @account_delete_button.
  ///
  /// In en, this message translates to:
  /// **'Delete my account'**
  String get account_delete_button;

  /// No description provided for @account_delete_confirm_title.
  ///
  /// In en, this message translates to:
  /// **'Delete your account?'**
  String get account_delete_confirm_title;

  /// No description provided for @account_delete_confirm_body.
  ///
  /// In en, this message translates to:
  /// **'Your personal details will be removed within 30 days. You can cancel until then.'**
  String get account_delete_confirm_body;

  /// No description provided for @account_delete_confirm_yes.
  ///
  /// In en, this message translates to:
  /// **'Yes, delete'**
  String get account_delete_confirm_yes;

  /// No description provided for @account_delete_requested.
  ///
  /// In en, this message translates to:
  /// **'Request sent. We will remove your details within 30 days.'**
  String get account_delete_requested;

  /// No description provided for @account_delete_status_title.
  ///
  /// In en, this message translates to:
  /// **'Deletion requested'**
  String get account_delete_status_title;

  /// No description provided for @account_delete_status_body.
  ///
  /// In en, this message translates to:
  /// **'Your personal details will be removed within 30 days of the request. Business records are kept.'**
  String get account_delete_status_body;

  /// No description provided for @account_delete_status_since.
  ///
  /// In en, this message translates to:
  /// **'Requested on {date}'**
  String account_delete_status_since(String date);

  /// No description provided for @account_delete_cancel_button.
  ///
  /// In en, this message translates to:
  /// **'Cancel request'**
  String get account_delete_cancel_button;

  /// No description provided for @account_delete_cancelled.
  ///
  /// In en, this message translates to:
  /// **'Request cancelled. Your account stays active.'**
  String get account_delete_cancelled;

  /// No description provided for @account_delete_offline_title.
  ///
  /// In en, this message translates to:
  /// **'No internet'**
  String get account_delete_offline_title;

  /// No description provided for @account_delete_offline_body.
  ///
  /// In en, this message translates to:
  /// **'This needs an internet connection. It cannot be saved for later. Connect and try again.'**
  String get account_delete_offline_body;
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
