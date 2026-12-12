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
  String get err_self_approval_forbidden =>
      'You cannot approve your own request.';

  @override
  String get err_approver_not_eligible => 'Your level cannot approve this.';

  @override
  String get err_blacklist_entry_open => 'Already blocked or request is open.';

  @override
  String get err_export_limit_reached => 'Too many exports running. Try later.';

  @override
  String get err_export_too_large =>
      'Too many rows to export. Narrow the filters.';

  @override
  String get err_escalation_limit_reached => 'Too many escalations. Try later.';

  @override
  String get err_missing_vehicle_details => 'Vehicle details are missing.';

  @override
  String get err_invalid_state_transition => 'This cannot be done right now.';

  @override
  String get err_idempotency_key_reused => 'Please try again.';

  @override
  String get err_wa_window_closed => 'The WhatsApp reply window is closed.';

  @override
  String get err_webhook_signature_invalid =>
      'The webhook signature is not valid.';

  @override
  String get err_template_not_approved =>
      'This WhatsApp template is not approved yet.';

  @override
  String get err_template_variable_missing =>
      'A value required by the template is missing.';

  @override
  String get err_wa_no_consent =>
      'This contact has not agreed to receive WhatsApp messages.';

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
  String get err_ai_disabled => 'Smart suggestions are switched off.';

  @override
  String get err_ai_not_consented => 'Smart suggestions are not approved here.';

  @override
  String get err_ai_output_invalid => 'Smart suggestion failed. Try again.';

  @override
  String get err_mailbox_not_connected => 'Mailbox is not connected.';

  @override
  String get err_email_domain_not_allowed =>
      'Only ATOL mailboxes can be connected.';

  @override
  String get err_language_not_supported =>
      'Only English and Hindi are supported.';

  @override
  String get err_draft_already_sent => 'Email was already sent.';

  @override
  String get err_signed_url_invalid =>
      'This download link has expired. Open the document again.';

  @override
  String get err_maps_daily_cap_reached =>
      'Daily map limit reached. Try tomorrow.';

  @override
  String get err_ai_question_refused =>
      'This question cannot be answered here.';

  @override
  String get err_audience_empty => 'No one matches this audience.';

  @override
  String get err_legacy_token_not_found => 'This token is not recognised';

  @override
  String get err_legacy_token_unusable => 'This token cannot be used';

  @override
  String get err_legacy_disabled => 'The legacy integration is switched off';

  @override
  String get err_claim_not_stuck =>
      'This request is not stuck: it is not claimed, was already applied, or was claimed less than 10 minutes ago.';

  @override
  String get err_flag_not_licensed =>
      'This feature belongs to a later phase that is not licensed yet, so it cannot be switched on.';

  @override
  String get err_scope_request_closed =>
      'This request for new scope is already closed.';

  @override
  String get err_legacy_sync_not_retryable =>
      'Only a failed sync can be retried';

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

  @override
  String state_last_updated(String time) {
    return 'Saved data. Last updated $time';
  }

  @override
  String get state_partial_failed =>
      'Some items could not load. Pull down to refresh.';

  @override
  String get outbox_saved_will_send =>
      'Saved. It will be sent when you are online.';

  @override
  String unit_vehicles(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count vehicles',
      one: '1 vehicle',
    );
    return '$_temp0';
  }

  @override
  String get priority_urgent => 'Urgent';

  @override
  String get priority_critical => 'Critical';

  @override
  String get req_list_title => 'Requirements for you';

  @override
  String get req_empty_title => 'No requirements right now';

  @override
  String get req_empty_body => 'New requirements will show here.';

  @override
  String get req_new => 'New';

  @override
  String req_route(String from, String to) {
    return '$from to $to';
  }

  @override
  String req_more_lines(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '+$count more routes',
      one: '+1 more route',
    );
    return '$_temp0';
  }

  @override
  String req_vehicles_of_type(int count, String type) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count vehicles, $type',
      one: '1 vehicle, $type',
    );
    return '$_temp0';
  }

  @override
  String req_loading_on(String when) {
    return 'Loading: $when';
  }

  @override
  String req_quote_by(String when) {
    return 'Quote by $when';
  }

  @override
  String get req_detail_title => 'Requirement';

  @override
  String get req_quote_deadline => 'Quote deadline';

  @override
  String get req_loading_point => 'Loading point';

  @override
  String get req_unloading_point => 'Unloading point';

  @override
  String get req_remarks => 'Remarks';

  @override
  String get req_my_vehicles => 'Your vehicles';

  @override
  String get req_no_allocation =>
      'No vehicle has been given to you on this requirement yet.';

  @override
  String req_line_no(int n) {
    return 'Route $n';
  }

  @override
  String req_weight_tonnes(String weight) {
    return 'Weight: $weight MT';
  }

  @override
  String req_vehicle_no(int n) {
    return 'Vehicle $n';
  }

  @override
  String get req_my_rate => 'Your agreed rate';

  @override
  String get req_vehicle_number => 'Vehicle number';

  @override
  String get req_driver => 'Driver';

  @override
  String get req_reporting_time => 'Reporting time';

  @override
  String get req_details_needed =>
      'Send the vehicle number and driver details.';

  @override
  String get req_add_vehicle => 'Add vehicle and driver';

  @override
  String get req_decline => 'We cannot give this vehicle';

  @override
  String get req_decline_title => 'Decline this vehicle?';

  @override
  String get req_decline_body => 'ATOL will ask someone else for this vehicle.';

  @override
  String get req_decline_confirm => 'Yes, decline';

  @override
  String get req_decline_done => 'Declined';

  @override
  String get req_decline_queued => 'Decline will be sent when you are online.';

  @override
  String get req_vehicle_saved => 'Vehicle details sent';

  @override
  String get req_vehicle_number_required => 'Enter the vehicle number';

  @override
  String get req_vehicle_number_invalid =>
      'Enter a valid number, for example MH04AB1234';

  @override
  String get req_driver_name => 'Driver name';

  @override
  String get req_driver_name_required => 'Enter the driver name';

  @override
  String get req_driver_mobile => 'Driver mobile number';

  @override
  String get req_send_details => 'Send details';

  @override
  String get team_requirements_title => 'My requirements';

  @override
  String get team_enquiries_title => 'Enquiries';

  @override
  String get team_kind_enquiry => 'Enquiry';

  @override
  String get team_kind_placement => 'Placement';

  @override
  String get team_empty_title => 'No requirements yet';

  @override
  String get team_empty_body =>
      'Enquiries and placements of your branch will show here.';

  @override
  String get fleet_title => 'Own fleet';

  @override
  String get fleet_set_available => 'Mark available';

  @override
  String get fleet_set_on_trip => 'Mark on trip';

  @override
  String get fleet_set_maintenance => 'Mark maintenance';

  @override
  String get fleet_stale => 'Not updated for a while. Please check.';

  @override
  String get fleet_saved => 'Status saved';

  @override
  String get fleet_empty_title => 'No own vehicles';

  @override
  String get fleet_empty_body => 'Vehicles of your branch will show here.';

  @override
  String get avail_title => 'My vehicles';

  @override
  String get avail_empty_title => 'No vehicles yet';

  @override
  String get avail_empty_body =>
      'Tap Add a vehicle to add your first one. ATOL can then offer you loads.';

  @override
  String get avail_none => 'You have not told ATOL about this vehicle yet.';

  @override
  String get avail_set_free => 'Tell when it is free';

  @override
  String get avail_set_not => 'Not available';

  @override
  String avail_free_line(String at, String place) {
    return 'Free from $at at $place';
  }

  @override
  String get avail_blocked => 'This vehicle is blocked. Call ATOL traffic.';

  @override
  String get avail_form_title => 'When is it free?';

  @override
  String get avail_pin_label => 'PIN code of the place where it is free';

  @override
  String get avail_pin_helper => 'The city fills in by itself.';

  @override
  String get avail_pin_needed => 'Enter the 6-digit PIN code first.';

  @override
  String get avail_when => 'Free from';

  @override
  String get avail_date => 'Date';

  @override
  String get avail_time => 'Time';

  @override
  String get avail_save => 'Save: vehicle is free';

  @override
  String get avail_saved => 'Saved. ATOL can see it now.';

  @override
  String get avail_saved_not => 'Saved: not available.';

  @override
  String get enq_new_button => 'New enquiry';

  @override
  String get enq_new_title => 'Post an enquiry';

  @override
  String get enq_client => 'Client';

  @override
  String get enq_from => 'From';

  @override
  String get enq_to => 'To';

  @override
  String get enq_vehicle_type => 'Vehicle type';

  @override
  String get enq_vehicles_count => 'Number of vehicles';

  @override
  String get enq_fewer => 'One less';

  @override
  String get enq_more => 'One more';

  @override
  String get enq_loading_time => 'Loading date and time';

  @override
  String get enq_remarks => 'Remarks (optional)';

  @override
  String get enq_required => 'Please choose this';

  @override
  String get enq_location_hint => 'City name, old name or PIN';

  @override
  String get enq_pin_helper => 'Know the PIN? Type it to fill the From city.';

  @override
  String get enq_pin_no_location =>
      'This PIN has no matching city in the list. Choose From yourself.';

  @override
  String get enq_post_button => 'Post enquiry';

  @override
  String get enq_post_now => 'Post now';

  @override
  String get enq_saved_not_posted =>
      'The enquiry is saved but not posted yet. Tap Post now.';

  @override
  String get enq_duplicate_title => 'Similar enquiry exists';

  @override
  String get enq_duplicate_body =>
      'A similar enquiry was posted recently. Post this one too?';

  @override
  String enq_duplicate_body_numbers(String numbers) {
    return 'A similar enquiry was posted recently: $numbers. Post this one too?';
  }

  @override
  String get enq_no_vendor_body =>
      'No vendor matches this route. It will go to branches only.';

  @override
  String get enq_confirm_title => 'Please confirm';

  @override
  String get enq_post_anyway => 'Yes, post';

  @override
  String get enq_posted_title => 'Enquiry posted';

  @override
  String get enq_done => 'Done';

  @override
  String get enq_post_another => 'Post another';

  @override
  String get enq_type_vehicles => 'Vehicles';

  @override
  String get enq_type_rfq => 'Large enquiry (RFQ)';

  @override
  String get enq_copy_previous => 'Copy previous';

  @override
  String get enq_copy_title => 'Choose a past enquiry';

  @override
  String get enq_copy_empty => 'No past enquiries to copy yet.';

  @override
  String get enq_copy_empty_body =>
      'Post your first enquiry, then you can copy it next time.';

  @override
  String enq_copy_done(String number) {
    return 'Copied from $number. Choose the loading date and time.';
  }

  @override
  String get enq_copy_keep_note =>
      'The date is not copied. The customer file is not copied.';

  @override
  String get enq_attach_title => 'Customer email or RFQ';

  @override
  String get enq_attach_pick => 'Attach file';

  @override
  String get enq_attach_help =>
      'PDF, Excel, Word, email or photo. Up to 25 MB.';

  @override
  String get enq_attach_required => 'Attach the customer email or RFQ';

  @override
  String get enq_attach_type =>
      'This file type is not allowed. Use PDF, Excel, Word, email or photo.';

  @override
  String get enq_attach_size => 'This file is larger than 25 MB.';

  @override
  String get enq_attach_empty => 'This file is empty.';

  @override
  String get enq_attach_remove => 'Remove file';

  @override
  String get enq_attach_uploading => 'Sending the file...';

  @override
  String get enq_attach_gone =>
      'A file is no longer on this phone. Attach it again.';

  @override
  String get enq_branches_only_title => 'Goes to ATOL branches only';

  @override
  String get enq_branches_only_body =>
      'An RFQ is never sent to brokers or lorry owners.';

  @override
  String get enq_summary => 'Short summary';

  @override
  String get enq_draft_restored => 'Your saved draft was brought back.';

  @override
  String get enq_draft_discard => 'Discard draft';

  @override
  String get enq_draft_kept =>
      'Saved on this phone. Connect to the internet and tap Post.';

  @override
  String get enq_duplicate_list => 'Similar enquiries';

  @override
  String enq_duplicate_owner(String name) {
    return 'Owner: $name';
  }

  @override
  String enq_duplicate_hidden(int count) {
    return '$count more in branches you cannot open.';
  }

  @override
  String get enq_duplicate_reason => 'Why post it again?';

  @override
  String get enq_duplicate_reason_short => 'Write the reason.';

  @override
  String get picker_search => 'Search';

  @override
  String get picker_no_results => 'Nothing found';

  @override
  String get picker_no_results_body => 'Try another spelling.';

  @override
  String get pin_label => 'PIN code';

  @override
  String pin_found(String city, String district, String state) {
    return '$city, $district, $state';
  }

  @override
  String get pin_offline_unknown =>
      'No internet and this PIN is not saved on the phone yet.';

  @override
  String get push_title => 'Notifications';

  @override
  String get push_headline => 'Get new requirements on time';

  @override
  String get push_body =>
      'Allow notifications so ATOL can tell you about new requirements and deadlines. You can change this any time in the phone settings.';

  @override
  String get push_point_new => 'A new requirement for you';

  @override
  String get push_point_deadline => 'Quote time is about to end';

  @override
  String get push_point_quiet => 'No spam. Only what needs your action.';

  @override
  String get push_allow => 'Allow notifications';

  @override
  String get push_not_now => 'Not now';

  @override
  String get push_channel_requirements => 'Requirements';

  @override
  String get push_channel_critical => 'Urgent requirements';

  @override
  String get err_confirmation_required => 'Please confirm to continue.';

  @override
  String get err_pin_not_found => 'This PIN was not found.';

  @override
  String get err_invalid_pin => 'Enter a 6-digit PIN code.';

  @override
  String get err_qty_exceeds_remaining =>
      'Not enough vehicles are left on this line.';

  @override
  String get err_qty_exceeds_required =>
      'You asked for more vehicles than needed.';

  @override
  String get err_vendor_not_recipient =>
      'This vendor was not sent the requirement.';

  @override
  String get err_not_own_fleet => 'This vehicle is not in your own fleet.';

  @override
  String get err_invalid_date_range => 'The end must be after the start.';

  @override
  String get err_invalid_mobile => 'Enter a valid 10-digit mobile number.';

  @override
  String get err_invalid_reg_no =>
      'Enter a valid vehicle number, for example MH04AB1234.';

  @override
  String get err_loading_time_passed => 'Loading time has passed.';

  @override
  String get err_vehicle_not_available => 'This vehicle is not available.';

  @override
  String get err_ref_not_found => 'One of the chosen items no longer exists.';

  @override
  String get err_role_in_use =>
      'People still hold this role. Remove it from them first.';

  @override
  String get err_role_self_edit_forbidden =>
      'You cannot change the rights of a role you hold yourself. Ask another administrator.';

  @override
  String get err_privilege_escalation_forbidden =>
      'You can only give rights that you hold yourself.';

  @override
  String get err_system_role_protected =>
      'This is a system role. This change would lock people out, so it is not allowed.';

  @override
  String get err_dependencies_exist =>
      'This is still in use, so it cannot be deactivated. Move or remove what uses it first.';

  @override
  String get err_branch_has_employees =>
      'This branch still has active employees. Move them to another branch first.';

  @override
  String get err_level_in_use =>
      'People still hold this level in this vertical. Move them first, then switch it off.';

  @override
  String get err_level_locked => 'Levels 1 and 2 cannot be switched off.';

  @override
  String get err_reporting_loop =>
      'This reporting line would loop back to the same person. Choose another manager.';

  @override
  String get err_delegation_overlap =>
      'This person already has a delegate for these dates.';

  @override
  String get err_alias_taken =>
      'This alternate name already belongs to another place.';

  @override
  String get err_similar_exists => 'A very similar entry already exists.';

  @override
  String get err_import_has_errors =>
      'The file still has errors. Fix them and upload again.';

  @override
  String get err_import_prerequisite_missing =>
      'Load the earlier masters first, then try this import.';

  @override
  String get err_import_file_invalid =>
      'The file could not be read. Use the ATOL template.';

  @override
  String get common_back => 'Go back';

  @override
  String get rate_voice_tooltip => 'Say the rate';

  @override
  String get rate_voice_stop => 'Stop listening';

  @override
  String get rate_voice_listening =>
      'Listening. Say the rate, for example \"fifteen thousand\".';

  @override
  String get rate_voice_heard => 'Heard this. Please check the rate.';

  @override
  String get rate_voice_not_understood =>
      'Could not understand. Say the rate again or type it.';

  @override
  String get rate_voice_unavailable =>
      'Voice is not available on this phone. Please type the rate.';

  @override
  String get voice_mic_blocked =>
      'Microphone is blocked. Allow it in Settings to speak the rate.';

  @override
  String get logout_unsent_title => 'Items not sent';

  @override
  String logout_unsent_body(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count items not sent will be removed. Sign out anyway?',
      one: '1 item not sent will be removed. Sign out anyway?',
    );
    return '$_temp0';
  }

  @override
  String rate_words(String words) {
    return 'In words: $words rupees';
  }

  @override
  String get quote_title => 'Your quotation';

  @override
  String get quote_edit_title => 'Change your quotation';

  @override
  String get quote_now => 'Send quotation';

  @override
  String get quote_rate_label => 'Rate per vehicle (₹)';

  @override
  String get quote_rate_required => 'Enter the rate in numbers';

  @override
  String get quote_rate_too_high => 'This rate is too high. Please check.';

  @override
  String get quote_qty_label => 'How many vehicles can you give';

  @override
  String get quote_qty_less => 'One less';

  @override
  String get quote_qty_more => 'One more';

  @override
  String get quote_availability_label => 'When will the vehicle be free';

  @override
  String get quote_avail_now => 'Available today';

  @override
  String get quote_avail_later => 'Another date';

  @override
  String get quote_avail_date => 'Choose date';

  @override
  String get quote_avail_time => 'Choose time';

  @override
  String get quote_date_required => 'Choose the date';

  @override
  String get quote_remarks_label => 'Remarks (optional)';

  @override
  String get quote_pick_line => 'Which vehicle line';

  @override
  String quote_last_rate(String rate, String date) {
    return 'Your last rate on this route: $rate ($date)';
  }

  @override
  String quote_revision(int n) {
    return 'Changed $n times';
  }

  @override
  String get quote_submit => 'Submit quotation';

  @override
  String get quote_save => 'Save changes';

  @override
  String get quote_withdraw => 'Withdraw quote';

  @override
  String get quote_not_available => 'Cannot supply';

  @override
  String get quote_confirm_title => 'Send this quotation?';

  @override
  String quote_confirm_body(String rate, int qty, String route) {
    return '$rate per vehicle, $qty vehicle(s), $route. Send?';
  }

  @override
  String get quote_confirm_yes => 'Yes, send';

  @override
  String get quote_sent => 'Quotation sent';

  @override
  String get quote_updated => 'Quotation changed';

  @override
  String get quote_decline_title => 'Cannot supply?';

  @override
  String get quote_decline_body =>
      'We will tell ATOL that you cannot give a vehicle for this requirement.';

  @override
  String get quote_decline_yes => 'Yes, cannot supply';

  @override
  String get quote_declined_done => 'ATOL has been told';

  @override
  String get quote_withdraw_title => 'Withdraw this quotation?';

  @override
  String get quote_withdraw_body =>
      'ATOL will no longer see your rate. You can send a new quotation until the quote time ends.';

  @override
  String get quote_withdraw_yes => 'Withdraw';

  @override
  String get quote_withdraw_keep => 'Keep it';

  @override
  String get quote_withdrawn_done => 'Quotation withdrawn';

  @override
  String get quote_not_sent_body =>
      'Your quotation is saved on this phone and will be sent when the network returns.';

  @override
  String get quote_cancel_unsent => 'Cancel and write again';

  @override
  String get quotes_title => 'My quotes';

  @override
  String get quotes_filter_all => 'All';

  @override
  String get quotes_filter_pending => 'Waiting';

  @override
  String get quotes_filter_selected => 'Selected';

  @override
  String get quotes_filter_not_selected => 'Not selected';

  @override
  String get quotes_empty_title => 'No quotations yet';

  @override
  String get quotes_empty_body => 'Quotations you send will show here.';

  @override
  String get quotes_requirement_unknown => 'Requirement';

  @override
  String quotes_vehicles_offered(int n) {
    return '$n vehicle(s) offered';
  }

  @override
  String quotes_sent_on(String when) {
    return 'Sent $when';
  }

  @override
  String quotes_edit_until(String when) {
    return 'You can change it until $when';
  }

  @override
  String get quotes_unsent_title => 'New quotation';

  @override
  String get assist_title => 'Enter vendor rate';

  @override
  String get assist_vendor_label => 'Vendor';

  @override
  String get assist_pick_vendor => 'Choose vendor';

  @override
  String get assist_vendor_required => 'Choose the vendor';

  @override
  String get assist_source_label => 'How did you get the rate';

  @override
  String get assist_source_phone => 'Phone call';

  @override
  String get assist_source_whatsapp => 'WhatsApp reply';

  @override
  String get assist_note_label => 'Call note (optional)';

  @override
  String get assist_save => 'Save rate';

  @override
  String get assist_confirm_title => 'Save this rate?';

  @override
  String assist_confirm_body(String vendor, String rate, int qty) {
    return '$vendor: $rate per vehicle, $qty vehicle(s). Save?';
  }

  @override
  String get assist_confirm_yes => 'Yes, save';

  @override
  String get assist_saved => 'Rate saved';

  @override
  String get tasks_title => 'Tasks';

  @override
  String get tasks_mine => 'My tasks';

  @override
  String get tasks_team => 'My team';

  @override
  String get tasks_filter_flagged => 'Needs reassignment only';

  @override
  String get task_flagged_note =>
      'The owner of this task left or moved. A manager must give it to someone else.';

  @override
  String get tasks_empty_title => 'No tasks';

  @override
  String get tasks_empty_body => 'New tasks will show here.';

  @override
  String tasks_overdue_count(int n) {
    return '$n late';
  }

  @override
  String get task_detail_title => 'Task';

  @override
  String get task_acknowledge => 'Seen, I will do it';

  @override
  String get task_acknowledged => 'Task acknowledged';

  @override
  String task_assigned_to(String name) {
    return 'With: $name';
  }

  @override
  String task_left(String time) {
    return '$time left';
  }

  @override
  String task_late_by(String time) {
    return 'Late by $time';
  }

  @override
  String task_due_at(String when) {
    return 'Due $when';
  }

  @override
  String task_dur_dh(int d, int h) {
    return '$d day $h h';
  }

  @override
  String task_dur_hm(int h, int m) {
    return '$h h $m min';
  }

  @override
  String task_dur_m(int m) {
    return '$m min';
  }

  @override
  String get task_dur_lt1 => 'under 1 min';

  @override
  String get task_owner => 'Owner';

  @override
  String get task_branch => 'Branch';

  @override
  String get task_need_help => 'Need help';

  @override
  String get task_help_title => 'Ask for help';

  @override
  String get task_help_reason => 'Why do you need help';

  @override
  String get task_help_send => 'Send';

  @override
  String get task_help_sent => 'Your manager has been told';

  @override
  String get task_escalation_steps => 'Escalation steps';

  @override
  String get task_no_escalation => 'Not escalated';

  @override
  String task_sent_to(String name) {
    return 'Sent to $name';
  }

  @override
  String task_fired_at(String when) {
    return 'At $when';
  }

  @override
  String task_step_acknowledged(String name) {
    return 'Seen by $name';
  }

  @override
  String get task_step_waiting => 'Waiting to be seen';

  @override
  String get task_escalation_ack => 'I have seen this';

  @override
  String get task_escalation_acknowledged => 'Escalation acknowledged';

  @override
  String get task_type_branch_ack => 'Acknowledge new requirement';

  @override
  String get task_type_quote_collection => 'Collect quotations';

  @override
  String get task_type_rate_to_client => 'Send rate to client';

  @override
  String get task_type_placement_confirm => 'Confirm vehicle';

  @override
  String get task_type_email_reply => 'Reply to email';

  @override
  String get task_type_wa_reply => 'Reply on WhatsApp';

  @override
  String get task_type_promise_followup => 'Follow up on promise';

  @override
  String get task_type_approval => 'Approval';

  @override
  String get task_type_general => 'Task';

  @override
  String get task_reason_ack_overdue => 'Not acknowledged in time';

  @override
  String get task_reason_quote_overdue => 'Quotations are late';

  @override
  String get task_reason_rate_not_updated => 'Rate not updated';

  @override
  String get task_reason_confirm_overdue => 'Vehicle confirmation is late';

  @override
  String get task_reason_email_sla => 'Email not answered in time';

  @override
  String get task_reason_failed_placement => 'Placement failed';

  @override
  String get task_reason_manual => 'Help asked by the owner';

  @override
  String get wa_title => 'WhatsApp';

  @override
  String get wa_empty_title => 'No conversations for you';

  @override
  String get wa_empty_body => 'Messages assigned to you will show here.';

  @override
  String get wa_not_connected_title => 'WhatsApp is not connected yet';

  @override
  String get wa_not_connected_body =>
      'WhatsApp is not connected yet. Messages will appear here once ATOL connects it.';

  @override
  String get wa_unknown_contact => 'Number not in vendor list';

  @override
  String get wa_media_message => 'Photo or file';

  @override
  String wa_unread(int n) {
    return '$n new';
  }

  @override
  String get wa_window_open => 'Can reply';

  @override
  String get wa_window_closed_chip => 'Template only';

  @override
  String get wa_no_messages => 'No messages yet';

  @override
  String get wa_reply_hint => 'Write a reply';

  @override
  String get wa_send => 'Send';

  @override
  String get wa_quick_replies => 'Quick replies';

  @override
  String get wa_no_quick_replies => 'No quick replies saved.';

  @override
  String get wa_send_template => 'Send approved template';

  @override
  String get wa_template_title => 'Choose template';

  @override
  String get wa_template_hint =>
      'The 24-hour window is closed. Only an approved template can be sent.';

  @override
  String get wa_template_none_title => 'No template available';

  @override
  String get wa_template_none_body =>
      'No approved template found. Ask the admin.';

  @override
  String get wa_template_forbidden_body =>
      'You cannot see the template list. Ask the admin.';

  @override
  String get wa_template_value_required => 'This is needed';

  @override
  String get wa_template_send => 'Send template';

  @override
  String get wa_template_sent => 'Template sent';

  @override
  String get notif_title => 'Notifications';

  @override
  String get notif_mark_all_read => 'Mark all as read';

  @override
  String notif_bell_unread(int n) {
    return 'Notifications, $n new';
  }

  @override
  String get notif_new => 'New';

  @override
  String get notif_acknowledge => 'Got it';

  @override
  String get notif_acknowledged => 'Acknowledged';

  @override
  String get notif_empty_title => 'No notifications';

  @override
  String get notif_empty_body => 'New alerts will show here.';

  @override
  String get notif_generic_title => 'New notification';

  @override
  String get notif_type_requirement_posted => 'New requirement';

  @override
  String get notif_type_requirement_updated => 'Requirement changed';

  @override
  String get notif_type_requirement_cancelled => 'Requirement cancelled';

  @override
  String get notif_type_quote_received => 'Quotation received';

  @override
  String get notif_type_quote_revised => 'Quotation changed';

  @override
  String get notif_type_quote_withdrawn => 'Quotation withdrawn';

  @override
  String get notif_type_quote_not_selected => 'Quotation not selected';

  @override
  String get notif_type_quote_selected => 'Quotation selected';

  @override
  String get notif_type_placement_failed => 'Placement failed';

  @override
  String get notif_type_task_assigned => 'New task for you';

  @override
  String get notif_type_task_reassigned => 'Task moved';

  @override
  String get notif_type_task_ack_overdue => 'Task not acknowledged';

  @override
  String get notif_type_escalation_raised => 'Escalated to you';

  @override
  String get notif_type_escalation_acknowledged => 'Escalation seen';

  @override
  String get notif_type_approval_requested => 'Approval needed';

  @override
  String get notif_type_approval_decided => 'Approval decided';

  @override
  String get notif_type_wa_reply_overdue => 'WhatsApp reply is late';

  @override
  String get notif_type_email_assigned => 'Email assigned to you';

  @override
  String get notif_type_summary_daily => 'Daily summary';

  @override
  String get notif_wa_template_blocked_title => 'WhatsApp template blocked';

  @override
  String notif_wa_template_blocked_body(String template, String status) {
    return 'Template $template is $status. Only approved templates can be sent.';
  }

  @override
  String get notif_wa_template_variable_missing_title =>
      'WhatsApp message blocked';

  @override
  String notif_wa_template_variable_missing_body(
    String template,
    String variable,
  ) {
    return 'Template $template needs a value for $variable.';
  }

  @override
  String get notif_wa_template_status_title => 'WhatsApp template update';

  @override
  String notif_wa_template_status_body(
    String code,
    String language,
    String status,
  ) {
    return 'Template $code ($language) is now $status.';
  }

  @override
  String get notif_wa_template_category_title =>
      'WhatsApp template category changed';

  @override
  String notif_wa_template_category_body(
    String code,
    String language,
    String category,
  ) {
    return 'Template $code ($language) is now $category. Check the message cost.';
  }

  @override
  String notif_wa_quality_title(String rating) {
    return 'WhatsApp number quality: $rating';
  }

  @override
  String notif_wa_quality_body(String rating) {
    return 'The quality rating of the WhatsApp number is $rating. Review message volume and opt-outs.';
  }

  @override
  String get notif_wa_budget_80_title => 'WhatsApp budget 80% used';

  @override
  String get notif_wa_budget_100_title => 'WhatsApp budget fully used';

  @override
  String notif_wa_budget_body(String month, String percent) {
    return '$month: spend has reached $percent% of the monthly budget.';
  }

  @override
  String get notif_wa_account_title => 'WhatsApp account update';

  @override
  String notif_wa_account_body(String event) {
    return 'Meta reported: $event.';
  }

  @override
  String get notif_wa_message_assigned_title => 'New WhatsApp message';

  @override
  String get notif_wa_message_assigned_body =>
      'A WhatsApp conversation is assigned to you.';

  @override
  String get notif_wa_conversation_assigned_title =>
      'WhatsApp conversation assigned to you';

  @override
  String get notif_wa_conversation_assigned_body => 'Open the inbox to reply.';

  @override
  String get notif_message_failed_title => 'Message not delivered';

  @override
  String notif_message_failed_body(String code) {
    return 'A message you sent could not be delivered (code $code).';
  }

  @override
  String get translate_to_hindi => 'Translate to Hindi';

  @override
  String get translate_to_english => 'Translate to English';

  @override
  String get translate_hide => 'Hide translation';

  @override
  String get translate_suggestion => 'Translation (a suggestion, please check)';

  @override
  String get kpi_title => 'Key figures';

  @override
  String kpi_period(String from, String to) {
    return 'Figures from $from to $to';
  }

  @override
  String get kpi_open_enquiries => 'Open enquiries';

  @override
  String get kpi_open_placements => 'Open placements';

  @override
  String get kpi_enquiries_received => 'Enquiries received';

  @override
  String get kpi_enquiry_conversion => 'Enquiries turned into business';

  @override
  String get kpi_placement_success => 'Placements done';

  @override
  String kpi_pct(String value) {
    return '$value%';
  }

  @override
  String get kpi_on_target => 'On target';

  @override
  String get kpi_below_target => 'Below target';

  @override
  String get funnel_enquiry_title => 'Enquiries funnel';

  @override
  String get funnel_placement_title => 'Placements funnel';

  @override
  String get funnel_received => 'Received';

  @override
  String get funnel_good_rate => 'Good rate found';

  @override
  String get funnel_rate_in_time => 'Rate sent in time';

  @override
  String get funnel_rate_not_updated => 'Rate not updated';

  @override
  String get funnel_converted => 'Turned into business';

  @override
  String get funnel_requested => 'Requested';

  @override
  String get funnel_placed => 'Placed';

  @override
  String get funnel_partial => 'Partly placed';

  @override
  String get funnel_failed => 'Failed';

  @override
  String get funnel_open => 'Still open';

  @override
  String get red_title => 'Needs attention now';

  @override
  String get red_escalations => 'Escalated to level 2';

  @override
  String get red_rate_not_updated => 'Rate not updated';

  @override
  String get red_overdue_placements => 'Placements past the deadline';

  @override
  String get red_other => 'Needs attention';

  @override
  String get red_none => 'Nothing is late. All good.';

  @override
  String red_more(int count) {
    return '$count more';
  }

  @override
  String red_since(String time) {
    return 'Waiting since $time';
  }

  @override
  String get briefing_title => 'Today\'s briefing';

  @override
  String get briefing_offline =>
      'You are offline and no saved briefing is on this phone. It will load when you are online.';

  @override
  String get briefing_unavailable =>
      'The briefing is not available right now. The figures below are still up to date.';

  @override
  String get briefing_not_ready => 'Today\'s briefing is not ready yet.';

  @override
  String get briefing_source_ai =>
      'Written with AI from the figures. Please check.';

  @override
  String get briefing_source_plain => 'A plain list of today\'s figures.';

  @override
  String get briefing_read_all => 'Read all';

  @override
  String get briefing_show_less => 'Show less';

  @override
  String get email_card_title => 'Unanswered emails';

  @override
  String email_unanswered_count(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count emails waiting for a reply',
      one: '1 email waiting for a reply',
      zero: 'No unanswered emails',
    );
    return '$_temp0';
  }

  @override
  String get email_overdue => 'Overdue';

  @override
  String get email_urgent => 'Urgent';

  @override
  String get email_waiting => 'Waiting for reply';

  @override
  String email_reply_due(String time) {
    return 'Reply due $time';
  }

  @override
  String get email_not_connected_title => 'Email is not connected';

  @override
  String get email_not_connected =>
      'Email is not switched on yet. Everything else works. Ask your administrator to connect the mailbox.';

  @override
  String get email_list_title => 'Unanswered emails';

  @override
  String get email_filter_all => 'All';

  @override
  String get email_empty_title => 'No emails waiting';

  @override
  String get email_empty_body => 'Every email has a reply.';

  @override
  String get email_thread_title => 'Email summary';

  @override
  String email_owner(String name) {
    return 'Owner: $name';
  }

  @override
  String email_message_count(String count) {
    return '$count messages in this thread';
  }

  @override
  String get email_summary_title => 'Summary';

  @override
  String get email_summary_note => 'Written by AI. A suggestion, please check.';

  @override
  String get email_summary_none => 'No summary yet. Tap the button to get one.';

  @override
  String get email_summarise => 'Summarise this email';

  @override
  String get email_summarise_again => 'Summarise again';

  @override
  String get email_last_message => 'Latest message';

  @override
  String get email_reply_on_web => 'To reply or assign, use the web portal.';

  @override
  String get finder_title => 'Vendor finder';

  @override
  String get finder_route => 'Route';

  @override
  String get finder_period_this_month => 'This month';

  @override
  String finder_period_months(int count) {
    return '$count months';
  }

  @override
  String get finder_start_title => 'Choose a route and vehicle';

  @override
  String get finder_start_body =>
      'Past vendors will be listed, cheapest first.';

  @override
  String get finder_empty_title => 'No vendors with history';

  @override
  String get finder_empty_body =>
      'Try a longer period, or find vendors from the requirement.';

  @override
  String get finder_lowest => 'Lowest';

  @override
  String get finder_average => 'Average';

  @override
  String get finder_last => 'Last';

  @override
  String finder_trips(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count trips',
      one: '1 trip',
    );
    return '$_temp0';
  }

  @override
  String finder_last_trip(String date) {
    return 'Last trip $date';
  }

  @override
  String finder_score(int score) {
    return 'Score $score';
  }

  @override
  String get finder_nearby => 'Nearby route';

  @override
  String finder_nearby_via(String route) {
    return 'Nearby route: $route';
  }

  @override
  String get finder_low_sample => 'Few trips, treat with care';

  @override
  String get finder_call => 'Call';

  @override
  String get finder_whatsapp => 'WhatsApp';

  @override
  String get finder_no_phone => 'No phone number saved for this vendor.';

  @override
  String get finder_wa_opted_out =>
      'This vendor has stopped WhatsApp messages.';

  @override
  String get finder_wa_no_number => 'No WhatsApp number saved for this vendor.';

  @override
  String get finder_no_number => 'No number to open for this vendor.';

  @override
  String get finder_cannot_open =>
      'Could not open the phone or WhatsApp on this device.';

  @override
  String get finder_needs_internet =>
      'You need internet to call from here. Every call is recorded.';

  @override
  String get outbox_title => 'Unsent items';

  @override
  String get outbox_empty_title => 'Everything is sent';

  @override
  String get outbox_empty_body => 'Nothing is waiting on this phone.';

  @override
  String get outbox_send_now => 'Send now';

  @override
  String get outbox_discard => 'Discard';

  @override
  String get outbox_discard_title => 'Discard this item?';

  @override
  String get outbox_discard_body =>
      'It will not be sent. This cannot be undone.';

  @override
  String get outbox_waiting_title => 'Not sent - will send when online';

  @override
  String get outbox_waiting_offline =>
      'There is no internet. It will be sent by itself, only once.';

  @override
  String get outbox_failed_title => 'Could not send';

  @override
  String get outbox_failed_generic =>
      'The server did not accept it. Tap Try again.';

  @override
  String get outbox_conflict_title => 'Closed before it could be sent';

  @override
  String get outbox_kind_quote => 'Quote';

  @override
  String get outbox_kind_quote_change => 'Quote change';

  @override
  String get outbox_kind_quote_withdraw => 'Quote withdrawn';

  @override
  String get outbox_kind_quote_decline => 'Quote declined';

  @override
  String get outbox_kind_task_ack => 'Task acknowledged';

  @override
  String get outbox_kind_task_escalate => 'Task escalated';

  @override
  String get outbox_kind_fleet => 'Vehicle status';

  @override
  String get outbox_kind_availability => 'Vehicle availability';

  @override
  String get outbox_kind_wa_reply => 'WhatsApp reply';

  @override
  String get outbox_kind_enquiry => 'Enquiry';

  @override
  String get outbox_kind_language => 'Language setting';

  @override
  String get outbox_kind_other => 'Update';

  @override
  String get note_voice_tooltip => 'Say the note';

  @override
  String get note_voice_listening => 'Listening. Say your note.';

  @override
  String get note_voice_heard => 'Heard this. Please check the text.';

  @override
  String get note_voice_not_understood =>
      'Could not hear anything. Speak again or type.';

  @override
  String get note_voice_unavailable =>
      'Voice is not available on this phone. Please type.';

  @override
  String get score_title => 'My score';

  @override
  String get score_this_month => 'This month';

  @override
  String get score_out_of => 'out of 100';

  @override
  String get score_rank_label => 'Your rank';

  @override
  String score_rank_value(int rank) {
    return 'Rank $rank';
  }

  @override
  String get score_not_ranked => 'Not ranked yet';

  @override
  String get score_not_ranked_hint =>
      'Your rank appears after enough trips this month.';

  @override
  String get score_speed_title => 'Quote speed';

  @override
  String score_speed_value(String time) {
    return 'You usually reply in $time';
  }

  @override
  String get score_speed_none => 'No quotes sent yet this month';

  @override
  String score_time_sec(int n) {
    return '$n sec';
  }

  @override
  String score_time_min(int n) {
    return '$n min';
  }

  @override
  String score_time_hr(int h, int m) {
    return '$h hr $m min';
  }

  @override
  String get score_quoted_label => 'Requirements you quoted';

  @override
  String get score_reliability_label => 'Trips delivered as promised';

  @override
  String get score_trips_label => 'Trips this month';

  @override
  String score_percent(String pct) {
    return '$pct%';
  }

  @override
  String get score_not_available => 'Not available yet';

  @override
  String score_updated(String time) {
    return 'Updated $time';
  }

  @override
  String get score_tip =>
      'Quote quickly and deliver on time to climb the ranking.';

  @override
  String get score_see_leaderboard => 'Top 10 brokers';

  @override
  String get leaderboard_title => 'Leaderboard';

  @override
  String leaderboard_month(String month) {
    return 'Month: $month';
  }

  @override
  String get leaderboard_you => 'You';

  @override
  String leaderboard_own_ranked(int rank) {
    return 'Your rank this month: $rank';
  }

  @override
  String leaderboard_own_not_ranked(int trips, int min) {
    return 'Not ranked yet. You have $trips trips; $min are needed.';
  }

  @override
  String leaderboard_trips(int n) {
    return '$n trips';
  }

  @override
  String leaderboard_points(String score) {
    return '$score points';
  }

  @override
  String get leaderboard_empty_title => 'No ranking yet';

  @override
  String get leaderboard_empty_body =>
      'The ranking appears once the month is over.';

  @override
  String leaderboard_not_ranked_count(int n) {
    return '$n more brokers are not ranked yet (too few trips).';
  }

  @override
  String get ann_title => 'Announcements';

  @override
  String ann_new_count(int n) {
    return '$n new';
  }

  @override
  String get ann_new => 'New';

  @override
  String get ann_read => 'Read';

  @override
  String get ann_must_read => 'Please read';

  @override
  String get ann_has_attachment => 'Has an attachment';

  @override
  String get ann_attachment_note =>
      'This message has an attachment. Ask ATOL or open the web portal to see it.';

  @override
  String get ann_empty_title => 'No announcements';

  @override
  String get ann_empty_body => 'Messages from ATOL will appear here.';

  @override
  String get ann_detail_title => 'Announcement';

  @override
  String get ann_open => 'Open';

  @override
  String get ann_mark_read_saved =>
      'Marked as read. It will be sent when you are online.';

  @override
  String get ann_not_saved_offline =>
      'Not opened yet. Connect to the internet to read this message.';

  @override
  String get outbox_kind_announcement_read => 'Announcement read';

  @override
  String get help_title => 'Help';

  @override
  String get help_show_tour => 'Show the tour again';

  @override
  String get help_call_helpdesk => 'Call helpdesk';

  @override
  String get help_no_helpdesk => 'Helpdesk number is not available.';

  @override
  String get help_call_failed => 'Could not open the dialler.';

  @override
  String get help_videos_title => 'Help videos';

  @override
  String get help_videos_empty_title => 'No videos yet';

  @override
  String get help_videos_empty_body => 'Short help videos will appear here.';

  @override
  String get help_video_watch => 'Watch';

  @override
  String get help_video_needs_internet => 'This video needs internet.';

  @override
  String get help_video_unavailable =>
      'This video cannot be played in the app yet.';

  @override
  String get help_tour_unavailable => 'There is no tour right now.';

  @override
  String get tour_title => 'Quick tour';

  @override
  String tour_step_of(int n, int total) {
    return 'Step $n of $total';
  }

  @override
  String get tour_next => 'Next';

  @override
  String get tour_skip => 'Skip';

  @override
  String get tour_done => 'Done';

  @override
  String get map_title => 'Map';

  @override
  String get map_not_configured_title => 'Map is not switched on yet';

  @override
  String get map_not_configured_body =>
      'Showing a list instead. Tap a job to see your own vehicles and vendors near the pick-up.';

  @override
  String get map_empty_title => 'Nothing on the map';

  @override
  String get map_empty_body =>
      'Open enquiries and placements with a known route appear here.';

  @override
  String map_not_on_map(int n) {
    return '$n without a location';
  }

  @override
  String get map_kind_enquiry => 'Enquiry';

  @override
  String get map_kind_placement => 'Placement';

  @override
  String get nearby_title => 'Near the pick-up';

  @override
  String nearby_pickup(String place) {
    return 'Pick-up: $place';
  }

  @override
  String nearby_own_title(String place) {
    return 'Own vehicles at $place';
  }

  @override
  String nearby_own_empty(String place) {
    return 'No free own vehicle at $place.';
  }

  @override
  String get nearby_vendors_title => 'Nearest vendors';

  @override
  String get nearby_vendors_empty => 'No vendor with a known base location.';

  @override
  String nearby_km(String km) {
    return '$km km away';
  }

  @override
  String get nearby_open_maps => 'Open in Maps app';

  @override
  String get nearby_maps_failed => 'Could not open the Maps app.';

  @override
  String get nearby_vendor_type_owner => 'Owner';

  @override
  String get nearby_vendor_type_broker => 'Broker';

  @override
  String get nearby_vendor_type_both => 'Broker and owner';

  @override
  String map_route(String from, String to) {
    return '$from to $to';
  }

  @override
  String get apr_title => 'Approvals';

  @override
  String get apr_empty_title => 'Nothing is waiting for you';

  @override
  String get apr_empty_body => 'New approvals will show up here.';

  @override
  String apr_capped(int count) {
    return 'Showing the newest $count of each kind. Decide some to see the rest.';
  }

  @override
  String apr_count(int count) {
    return '$count waiting for your decision';
  }

  @override
  String apr_waiting_badge(int count) {
    return '$count waiting';
  }

  @override
  String get apr_type_vendor => 'New vendor';

  @override
  String get apr_type_blacklist => 'Blacklist';

  @override
  String get apr_type_suspension => 'Suspension';

  @override
  String get apr_type_lift => 'Lift blacklist';

  @override
  String apr_requested_by(String name) {
    return 'Asked by $name';
  }

  @override
  String get apr_age_today => 'Today';

  @override
  String apr_age_days(int days) {
    String _temp0 = intl.Intl.pluralLogic(
      days,
      locale: localeName,
      other: '$days days ago',
      one: '1 day ago',
    );
    return '$_temp0';
  }

  @override
  String get apr_detail_title => 'Decide';

  @override
  String get apr_requested_by_label => 'Asked by';

  @override
  String get apr_requested_on => 'Asked on';

  @override
  String get apr_note_label => 'Note';

  @override
  String get apr_approve => 'Approve';

  @override
  String get apr_reject => 'Reject';

  @override
  String get apr_confirm_title => 'Approve this?';

  @override
  String apr_confirm_body(String type, String name) {
    return '$type: $name';
  }

  @override
  String get apr_confirm_yes => 'Yes, approve';

  @override
  String get apr_reject_title => 'Why are you rejecting?';

  @override
  String get apr_reason_label => 'Reason';

  @override
  String get apr_reason_required => 'Write the reason (at least 5 letters)';

  @override
  String get apr_approved => 'Approved';

  @override
  String get apr_rejected => 'Rejected';

  @override
  String get apr_needs_connection =>
      'No internet. Nothing was sent. Try again when you are online.';

  @override
  String get usr_title => 'Users';

  @override
  String get usr_search_label => 'Search name, mobile or email';

  @override
  String get usr_empty_title => 'No users found';

  @override
  String get usr_empty_body => 'Try another name or number.';

  @override
  String get usr_partner => 'Partner';

  @override
  String get usr_staff => 'Staff';

  @override
  String get usr_status_active => 'Active';

  @override
  String get usr_status_inactive => 'Deactivated';

  @override
  String get usr_detail_title => 'User';

  @override
  String get usr_kind_label => 'Role';

  @override
  String get usr_mobile_label => 'Mobile number';

  @override
  String get usr_email_label => 'Email';

  @override
  String get usr_deactivate => 'Deactivate';

  @override
  String get usr_deactivate_title => 'Deactivate this user?';

  @override
  String get usr_reason_label => 'Reason';

  @override
  String get usr_reason_required => 'Write the reason (at least 5 letters)';

  @override
  String get usr_deactivated => 'User deactivated and logged out everywhere';

  @override
  String get usr_activate => 'Activate';

  @override
  String get usr_activate_title => 'Activate this user?';

  @override
  String usr_activate_body(String name) {
    return '$name will be able to sign in again.';
  }

  @override
  String get usr_activated => 'User activated';

  @override
  String get usr_reset_access => 'Reset access';

  @override
  String get usr_reset_access_title => 'Reset access?';

  @override
  String usr_reset_access_body(String name) {
    return '$name will be logged out on every phone and must sign in again.';
  }

  @override
  String get usr_access_reset_done => 'Logged out everywhere';

  @override
  String get usr_reset_device => 'Reset device';

  @override
  String get usr_reset_device_title => 'Reset this partner\'s device?';

  @override
  String usr_reset_device_body(String name) {
    return '$name is logged out. The next OTP login registers the new phone.';
  }

  @override
  String get usr_device_reset_done =>
      'Device reset. The next OTP login registers the new phone.';

  @override
  String get usr_devices_title => 'Phones signed in';

  @override
  String get usr_no_devices => 'No phone is signed in.';

  @override
  String usr_last_seen(String when) {
    return 'Last used: $when';
  }

  @override
  String get usr_logout_device => 'Log out this phone';

  @override
  String get usr_logout_device_title => 'Log out this phone?';

  @override
  String usr_logout_device_body(String device) {
    return '$device will be logged out at once.';
  }

  @override
  String get usr_device_logged_out => 'Phone logged out';

  @override
  String get usr_last_approver =>
      'This is the last active MD or Director. Access changes need one of them to approve, so keep one active.';

  @override
  String get usr_last_admin =>
      'This is the last active administrator. Make another administrator first.';

  @override
  String get usr_needs_connection => 'No internet. Nothing was changed.';

  @override
  String get bio_setting_title => 'Unlock with fingerprint or face';

  @override
  String get bio_setting_body => 'Open the app without typing your password.';

  @override
  String get bio_enable_failed =>
      'Could not switch on. Check that a fingerprint or face is set up on this phone.';

  @override
  String get bio_prompt_reason => 'Unlock the ATOL Management app';

  @override
  String get bio_lock_title => 'App locked';

  @override
  String get bio_lock_body => 'Use your fingerprint or face to open the app.';

  @override
  String get bio_unlock => 'Unlock';

  @override
  String get bio_use_password => 'Use password instead';

  @override
  String bio_tries_left(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Not recognised. $count tries left.',
      one: 'Not recognised. 1 try left.',
    );
    return '$_temp0';
  }

  @override
  String get bio_failed_notice =>
      'Fingerprint or face was not recognised 3 times. Sign in with your password.';

  @override
  String get bio_changed_notice =>
      'The fingerprints or faces on this phone changed. Sign in with your password once.';

  @override
  String get fp_link => 'Forgot password?';

  @override
  String get fp_title => 'Forgot password';

  @override
  String get fp_subtitle =>
      'Enter your email or mobile number. We will send an OTP to your registered mobile number.';

  @override
  String get fp_send_otp => 'Send OTP';

  @override
  String get fp_reset_title => 'New password';

  @override
  String get fp_otp_sent =>
      'If the account exists, a 6-digit OTP was sent to the registered mobile number.';

  @override
  String get fp_new_password => 'New password';

  @override
  String get fp_confirm_password => 'Confirm new password';

  @override
  String get fp_password_rule =>
      'At least 10 characters with a capital letter, a small letter and a digit';

  @override
  String get fp_password_short => 'Use at least 10 characters';

  @override
  String get fp_password_long => 'Use at most 128 characters';

  @override
  String get fp_password_kinds =>
      'Add a capital letter, a small letter and a digit';

  @override
  String get fp_password_mismatch => 'Passwords do not match';

  @override
  String get fp_save => 'Save password';

  @override
  String get fp_done => 'Password changed. Sign in with the new password.';

  @override
  String get err_password_change_required => 'Set a new password to continue.';

  @override
  String get cp_title => 'Set a new password';

  @override
  String get cp_body =>
      'An administrator reset your password. Choose a new password to continue.';

  @override
  String get cp_current => 'Temporary password';

  @override
  String get cp_current_required => 'Enter the temporary password';

  @override
  String get cp_save => 'Save password';

  @override
  String get cp_done => 'Password changed.';

  @override
  String get cp_sign_out => 'Sign out';

  @override
  String get task_reassign => 'Give to someone else';

  @override
  String get task_reassign_title => 'Give this task to';

  @override
  String get task_reassign_search => 'Search a person';

  @override
  String get task_reassign_none => 'No person found';

  @override
  String get task_reassign_reason => 'Reason';

  @override
  String get task_reassign_reason_required =>
      'Write the reason (at least 5 letters)';

  @override
  String get task_reassign_pick_required => 'Choose a person';

  @override
  String get task_reassign_confirm => 'Give task';

  @override
  String task_reassigned(String name) {
    return 'Task given to $name';
  }

  @override
  String get task_reassign_needs_connection => 'No internet. Nothing was sent.';

  @override
  String get task_call_owner => 'Call the person responsible';

  @override
  String get task_call_failed => 'Could not open the phone dialler';

  @override
  String get apr_type_extension => 'Deadline extension';

  @override
  String get apr_type_costlier => 'Costlier quote';

  @override
  String get apr_new_deadline_label => 'New deadline';

  @override
  String get apr_variance_label => 'Above the cheapest quote';

  @override
  String apr_variance_value(String pct) {
    return '$pct% more';
  }

  @override
  String get err_approval_pending =>
      'A request for this is already waiting for a decision.';

  @override
  String get notif_approval_approved_title => 'Request approved';

  @override
  String get notif_approval_rejected_title => 'Request rejected';

  @override
  String notif_approval_requested_extension(String label) {
    return 'Deadline extension for $label is waiting for your decision.';
  }

  @override
  String notif_approval_requested_costlier(String label) {
    return 'Costlier quote for $label is waiting for your decision.';
  }

  @override
  String notif_approval_decided_extension(String label) {
    return 'Deadline extension for $label.';
  }

  @override
  String notif_approval_decided_costlier(String label) {
    return 'Costlier quote selection for $label.';
  }

  @override
  String get notif_vendor_approved_title => 'New vendor approved';

  @override
  String get notif_vendor_rejected_title => 'New vendor rejected';

  @override
  String notif_vendor_decided_body(String firm, String note) {
    return '$firm. $note';
  }

  @override
  String get notif_task_reassign_title => 'Tasks need a new owner';

  @override
  String notif_task_reassign_body(String name, int count) {
    return '$name has open tasks that need a new owner: $count open task(s) must be reassigned.';
  }

  @override
  String get notif_enquiry_duplicate_title =>
      'Possible duplicate of your enquiry';

  @override
  String notif_enquiry_duplicate_body(
    String who,
    String number,
    String existing,
  ) {
    return '$who posted $number although it looks like your enquiry $existing.';
  }

  @override
  String get notif_type_task_reassign_flagged => 'Tasks need reassigning';

  @override
  String get notif_type_enquiry_duplicate_override =>
      'Duplicate enquiry posted';

  @override
  String get usr_reset_password => 'Reset password';

  @override
  String get usr_reset_confirm_title => 'Reset password?';

  @override
  String usr_reset_confirm_body(String name) {
    return '$name will be signed out everywhere and must set a new password at the next sign-in.';
  }

  @override
  String get usr_reset_done_title => 'Temporary password';

  @override
  String usr_reset_done_body(String name) {
    return 'Give this password to $name now. It is shown only once.';
  }

  @override
  String get usr_reset_copy => 'Copy password';

  @override
  String get usr_reset_copied => 'Password copied.';

  @override
  String get usr_reset_done => 'Done';

  @override
  String get enq_copy_offline_note =>
      'No connection: copied from this phone. Rates and other limits are checked when you send.';

  @override
  String get avail_add => 'Add a vehicle';

  @override
  String get addv_title => 'Add a vehicle';

  @override
  String get addv_type_label => 'Type of vehicle';

  @override
  String get addv_type_required => 'Choose the type of vehicle';

  @override
  String get addv_checked_note =>
      'ATOL checks a new vehicle number. You can use the vehicle after that.';

  @override
  String get addv_save => 'Save vehicle';

  @override
  String get addv_saved => 'Vehicle added. ATOL will check the number.';

  @override
  String get outbox_kind_vehicle_add => 'New vehicle';

  @override
  String get apr_type_change => 'Change request';

  @override
  String get apr_kind_role_permissions => 'Role permissions';

  @override
  String get apr_kind_role_field_groups => 'Role data access';

  @override
  String get apr_kind_setting => 'Setting';

  @override
  String get apr_kind_ai => 'AI settings';

  @override
  String get apr_kind_targets => 'Funnel targets';

  @override
  String get apr_change_what => 'What is changing';

  @override
  String get apr_change_reason => 'Reason given';

  @override
  String get apr_change_diff_title => 'What will change';

  @override
  String get apr_diff_now => 'Now';

  @override
  String get apr_diff_new => 'Will become';

  @override
  String get apr_diff_added => 'Will be added';

  @override
  String get apr_diff_removed => 'Will be removed';

  @override
  String get apr_value_empty => 'empty';

  @override
  String get apr_value_yes => 'Yes';

  @override
  String get apr_value_no => 'No';

  @override
  String get apr_stale_no_change =>
      'This change is already in place. Nothing is left to approve. You can reject it to close it.';

  @override
  String get apr_stale_other =>
      'This change can no longer be applied. You can only reject it.';

  @override
  String get hist_button => 'See change history';

  @override
  String get hist_title => 'Change history';

  @override
  String get hist_empty_title => 'No changes recorded';

  @override
  String get hist_empty_body => 'Changes to this record will show here.';

  @override
  String get hist_more => 'Show older changes';

  @override
  String get hist_action_create => 'Created';

  @override
  String get hist_action_update => 'Changed';

  @override
  String get hist_action_delete => 'Removed';

  @override
  String get hist_action_other => 'Updated';

  @override
  String hist_by(String name) {
    return 'by $name';
  }

  @override
  String hist_from_to(String before, String after) {
    return '$before to $after';
  }

  @override
  String hist_set_to(String after) {
    return 'set to $after';
  }

  @override
  String get hist_action_approve => 'Approved';

  @override
  String get hist_action_reject => 'Rejected';

  @override
  String get avail_pending_note =>
      'ATOL will confirm this vehicle first. After that you can tell when it is free.';

  @override
  String get err_vehicle_not_verified =>
      'This vehicle is waiting for ATOL to confirm it';

  @override
  String get err_onboarding_branch_required =>
      'Choose the branch that onboards this vendor';

  @override
  String get err_no_change => 'This request changes nothing';

  @override
  String get err_unsupported_entity =>
      'History is not available for this kind of record';

  @override
  String get apr_kind_org_structure => 'Organisation structure';

  @override
  String get apr_kind_org_levels => 'Levels and designations';

  @override
  String get apr_kind_employees => 'Employees';

  @override
  String get apr_change_operation => 'Operation';

  @override
  String get apr_change_new_only => 'Will be set to';

  @override
  String get apr_op_zone_create => 'Add a zone';

  @override
  String get apr_op_zone_update => 'Change a zone';

  @override
  String get apr_op_region_create => 'Add a region';

  @override
  String get apr_op_region_update => 'Change a region';

  @override
  String get apr_op_branch_create => 'Add a branch';

  @override
  String get apr_op_branch_update => 'Change a branch';

  @override
  String get apr_op_branch_working_hours => 'Change branch working hours';

  @override
  String get apr_op_branch_coverage => 'Change branch coverage';

  @override
  String get apr_op_holiday_create => 'Add a holiday';

  @override
  String get apr_op_holiday_remove => 'Remove a holiday';

  @override
  String get apr_op_level_rename => 'Rename a level';

  @override
  String get apr_op_vertical_levels => 'Change the levels of a vertical';

  @override
  String get apr_op_designation_create => 'Add a designation';

  @override
  String get apr_op_designation_update => 'Change a designation';

  @override
  String get apr_op_employee_create => 'Add an employee';

  @override
  String get apr_op_employee_update => 'Change an employee';

  @override
  String get apr_op_employee_deactivate => 'Deactivate an employee';

  @override
  String get apr_op_employee_branches => 'Change the branches of an employee';

  @override
  String get apr_kind_role_admin => 'Roles and user roles';

  @override
  String get apr_kind_ladder => 'Escalation ladder';

  @override
  String get apr_kind_trend => 'Trend alerts';

  @override
  String get apr_kind_setting_reset => 'Setting reset';

  @override
  String get apr_op_role_create => 'Add a role';

  @override
  String get apr_op_role_update => 'Change a role';

  @override
  String get apr_op_role_deactivate => 'Deactivate a role';

  @override
  String get apr_op_user_roles => 'Change the roles of a user';

  @override
  String get apr_op_ladder_save => 'Save the escalation ladder';

  @override
  String get apr_op_trend_config => 'Change the trend alert settings';

  @override
  String get apr_op_setting_reset => 'Remove a setting override';

  @override
  String get profile_privacy => 'Privacy policy';

  @override
  String get profile_privacy_hint => 'Read how we use your details';

  @override
  String get profile_privacy_open_failed =>
      'Could not open the page. Try again later.';

  @override
  String get profile_delete_account => 'Delete my account';

  @override
  String get profile_delete_account_hint => 'Ask us to remove your details';

  @override
  String get account_delete_title => 'Delete my account';

  @override
  String get account_delete_intro => 'If you delete your account:';

  @override
  String get account_delete_point_personal =>
      'Your personal details are removed within 30 days.';

  @override
  String get account_delete_point_business =>
      'Business records such as quotes, trips and payments are kept for the company\'s accounts.';

  @override
  String get account_delete_point_logout =>
      'You are logged out and cannot log in again.';

  @override
  String get account_delete_reason_label => 'Reason (optional)';

  @override
  String get account_delete_reason_hint => 'Tell us why you are leaving';

  @override
  String get account_delete_button => 'Delete my account';

  @override
  String get account_delete_confirm_title => 'Delete your account?';

  @override
  String get account_delete_confirm_body =>
      'Your personal details will be removed within 30 days. You can cancel until then.';

  @override
  String get account_delete_confirm_yes => 'Yes, delete';

  @override
  String get account_delete_requested =>
      'Request sent. We will remove your details within 30 days.';

  @override
  String get account_delete_status_title => 'Deletion requested';

  @override
  String get account_delete_status_body =>
      'Your personal details will be removed within 30 days of the request. Business records are kept.';

  @override
  String account_delete_status_since(String date) {
    return 'Requested on $date';
  }

  @override
  String get account_delete_cancel_button => 'Cancel request';

  @override
  String get account_delete_cancelled =>
      'Request cancelled. Your account stays active.';

  @override
  String get account_delete_offline_title => 'No internet';

  @override
  String get account_delete_offline_body =>
      'This needs an internet connection. It cannot be saved for later. Connect and try again.';
}
