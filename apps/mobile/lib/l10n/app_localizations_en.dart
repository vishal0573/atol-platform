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
}
