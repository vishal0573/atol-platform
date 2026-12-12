// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for Hindi (`hi`).
class AppLocalizationsHi extends AppLocalizations {
  AppLocalizationsHi([String locale = 'hi']) : super(locale);

  @override
  String get common_retry => 'फिर से कोशिश करें';

  @override
  String get common_cancel => 'रद्द करें';

  @override
  String get common_continue => 'आगे बढ़ें';

  @override
  String get common_logout => 'लॉगआउट';

  @override
  String get common_language => 'भाषा';

  @override
  String get common_demo_data => 'डेमो डेटा - असली नहीं';

  @override
  String get common_loading => 'लोड हो रहा है';

  @override
  String get lang_english => 'English';

  @override
  String get lang_hindi => 'हिन्दी';

  @override
  String get auth_partner_title => 'अपने मोबाइल नंबर से लॉगिन करें';

  @override
  String get auth_partner_subtitle => 'हम आपको 6 अंकों का OTP भेजेंगे';

  @override
  String get auth_mobile_label => 'मोबाइल नंबर';

  @override
  String get auth_mobile_required => 'अपना मोबाइल नंबर डालें';

  @override
  String get auth_mobile_invalid => 'सही 10 अंकों का मोबाइल नंबर डालें';

  @override
  String get auth_send_otp => 'OTP भेजें';

  @override
  String get auth_otp_title => 'OTP डालें';

  @override
  String auth_otp_sent_to(String mobile) {
    return 'हमने +91 $mobile पर 6 अंकों का OTP भेजा है';
  }

  @override
  String get auth_otp_incomplete => 'पूरे 6 अंक डालें';

  @override
  String get auth_otp_verify => 'जाँचें';

  @override
  String get auth_otp_resend => 'OTP फिर से भेजें';

  @override
  String auth_otp_resend_in(int seconds) {
    return '$seconds सेकंड में OTP फिर से भेजें';
  }

  @override
  String get auth_otp_change_number => 'नंबर बदलें';

  @override
  String get auth_staff_title => 'लॉगिन करें';

  @override
  String get auth_staff_subtitle =>
      'अपना ATOL ईमेल या मोबाइल नंबर इस्तेमाल करें';

  @override
  String get auth_identifier_label => 'ईमेल या मोबाइल नंबर';

  @override
  String get auth_identifier_required => 'अपना ईमेल या मोबाइल नंबर डालें';

  @override
  String get auth_password_label => 'पासवर्ड';

  @override
  String get auth_password_required => 'अपना पासवर्ड डालें';

  @override
  String get auth_password_show => 'पासवर्ड दिखाएँ';

  @override
  String get auth_password_hide => 'पासवर्ड छुपाएँ';

  @override
  String get auth_sign_in => 'लॉगिन';

  @override
  String home_greeting(String name) {
    return 'नमस्ते, $name';
  }

  @override
  String get home_requirements_title => 'मेरी रिक्वायरमेंट';

  @override
  String get home_demo_banner =>
      'यह सिर्फ़ डेमो डेटा है। असली रिक्वायरमेंट आगे के रिलीज़ में यहाँ दिखेंगी।';

  @override
  String get home_empty_title => 'अभी कोई रिक्वायरमेंट नहीं है';

  @override
  String get home_empty_body => 'नई रिक्वायरमेंट यहाँ दिखेंगी।';

  @override
  String home_demo_route(String from, String to) {
    return '$from से $to';
  }

  @override
  String home_demo_rate(String rate) {
    return 'रेट $rate';
  }

  @override
  String home_demo_due(String date) {
    return 'कोटेशन की आख़िरी तारीख़ $date';
  }

  @override
  String get home_demo_show_error => 'एरर स्क्रीन दिखाएँ';

  @override
  String get outbox_not_sent => 'भेजा नहीं गया - नेट आने पर भेजा जाएगा';

  @override
  String get outbox_failed => 'भेज नहीं पाए - फिर से भेजें';

  @override
  String outbox_pending_count(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count काम भेजना बाकी हैं',
      one: '1 काम भेजना बाकी है',
    );
    return '$_temp0';
  }

  @override
  String get state_empty_title => 'यहाँ अभी कुछ नहीं है';

  @override
  String get state_error_title => 'कुछ गड़बड़ हो गई';

  @override
  String get state_offline_banner =>
      'इंटरनेट नहीं है। सेव किया हुआ डेटा दिख रहा है।';

  @override
  String get state_forbidden_title => 'आपको इसकी अनुमति नहीं है';

  @override
  String get state_forbidden_body => 'ज़रूरत हो तो अपने मैनेजर से पूछें।';

  @override
  String get state_upgrade_title => 'कृपया ऐप अपडेट करें';

  @override
  String get state_upgrade_body =>
      'यह वर्ज़न बहुत पुराना है। आगे बढ़ने के लिए अपडेट करें।';

  @override
  String get err_network => 'इंटरनेट नहीं है। कनेक्शन देखकर फिर से कोशिश करें।';

  @override
  String get err_unknown => 'कुछ गड़बड़ हो गई। कृपया फिर से कोशिश करें।';

  @override
  String get err_server => 'सर्वर व्यस्त है। थोड़ी देर बाद फिर से कोशिश करें।';

  @override
  String get err_malformed_json => 'अनुरोध सही नहीं था।';

  @override
  String get err_invalid_query => 'अनुरोध सही नहीं था।';

  @override
  String get err_invalid_sort => 'अनुरोध सही नहीं था।';

  @override
  String get err_idempotency_key_required => 'कृपया फिर से कोशिश करें।';

  @override
  String get err_unauthenticated => 'कृपया फिर से लॉगिन करें।';

  @override
  String get err_invalid_credentials => 'ID या पासवर्ड ग़लत है।';

  @override
  String get err_token_expired =>
      'आपका सेशन खत्म हो गया। कृपया फिर से लॉगिन करें।';

  @override
  String get err_refresh_reused => 'कृपया फिर से लॉगिन करें।';

  @override
  String get err_device_revoked =>
      'इस फ़ोन को लॉगआउट कर दिया गया है। कृपया फिर से लॉगिन करें।';

  @override
  String get err_otp_invalid => 'OTP ग़लत है। देखकर फिर से डालें।';

  @override
  String get err_otp_expired => 'OTP का समय खत्म हो गया। नया OTP मँगवाएँ।';

  @override
  String get err_forbidden => 'आपको इसकी अनुमति नहीं है।';

  @override
  String get err_field_not_allowed => 'आप यह जानकारी नहीं बदल सकते।';

  @override
  String get err_account_locked => 'आपका अकाउंट लॉक है। ATOL से संपर्क करें।';

  @override
  String get err_vendor_blacklisted =>
      'यह वेंडर ब्लॉक है। ATOL से संपर्क करें।';

  @override
  String get err_not_found => 'यह नहीं मिला।';

  @override
  String get err_version_conflict =>
      'इसे किसी और ने बदल दिया है। फिर से खोलकर कोशिश करें।';

  @override
  String get err_duplicate => 'यह पहले से मौजूद है।';

  @override
  String get err_idempotency_in_progress =>
      'पहले से भेजा जा रहा है। कृपया रुकें।';

  @override
  String get err_quote_locked => 'इस कोटेशन में अब बदलाव नहीं हो सकता।';

  @override
  String get err_already_acknowledged => 'पहले ही देख लिया गया है।';

  @override
  String get err_link_expired => 'यह लिंक खत्म हो चुका है।';

  @override
  String get err_link_used => 'यह लिंक पहले इस्तेमाल हो चुका है।';

  @override
  String get err_file_too_large => 'फ़ाइल बहुत बड़ी है।';

  @override
  String get err_file_type_not_allowed => 'इस तरह की फ़ाइल नहीं चलेगी।';

  @override
  String get err_validation_failed => 'कृपया लाल निशान वाली जानकारी सुधारें।';

  @override
  String get err_quote_deadline_passed => 'कोटेशन का समय खत्म हो गया।';

  @override
  String get err_requirement_closed => 'यह रिक्वायरमेंट बंद हो चुकी है।';

  @override
  String get err_brokers_not_allowed_for_type =>
      'इस गाड़ी के लिए ब्रोकर कोटेशन नहीं दे सकते।';

  @override
  String get err_vehicle_blacklisted => 'यह गाड़ी ब्लॉक है।';

  @override
  String get err_driver_blacklisted => 'यह ड्राइवर ब्लॉक है।';

  @override
  String get err_self_approval_forbidden =>
      'आप अपना अनुरोध खुद मंज़ूर नहीं कर सकते।';

  @override
  String get err_approver_not_eligible => 'आपका स्तर इसे मंज़ूर नहीं कर सकता।';

  @override
  String get err_blacklist_entry_open => 'पहले से ब्लॉक है या अनुरोध खुला है।';

  @override
  String get err_export_limit_reached =>
      'बहुत सारे एक्सपोर्ट चल रहे हैं। बाद में कोशिश करें।';

  @override
  String get err_export_too_large =>
      'एक्सपोर्ट के लिए पंक्तियाँ बहुत ज़्यादा हैं। फ़िल्टर घटाएँ।';

  @override
  String get err_escalation_limit_reached =>
      'बहुत ज़्यादा एस्केलेशन। बाद में कोशिश करें।';

  @override
  String get err_missing_vehicle_details => 'गाड़ी की जानकारी बाकी है।';

  @override
  String get err_invalid_state_transition => 'अभी यह नहीं हो सकता।';

  @override
  String get err_idempotency_key_reused => 'कृपया फिर से कोशिश करें।';

  @override
  String get err_wa_window_closed => 'WhatsApp जवाब देने का समय खत्म हो गया।';

  @override
  String get err_webhook_signature_invalid => 'वेबहुक का सिग्नेचर सही नहीं है।';

  @override
  String get err_template_not_approved =>
      'यह WhatsApp टेम्पलेट अभी अप्रूव नहीं हुआ है।';

  @override
  String get err_template_variable_missing =>
      'टेम्पलेट के लिए ज़रूरी जानकारी नहीं मिली।';

  @override
  String get err_wa_no_consent =>
      'इस संपर्क ने WhatsApp संदेश पाने की अनुमति नहीं दी है।';

  @override
  String get err_app_upgrade_required =>
      'आगे बढ़ने के लिए कृपया ऐप अपडेट करें।';

  @override
  String get err_rate_limited => 'बहुत ज़्यादा कोशिशें हुईं। थोड़ा रुकें।';

  @override
  String get err_otp_throttled =>
      'OTP बहुत बार माँगा गया। कुछ मिनट बाद कोशिश करें।';

  @override
  String get err_internal_error =>
      'सर्वर व्यस्त है। थोड़ी देर बाद फिर से कोशिश करें।';

  @override
  String get err_provider_unavailable =>
      'सेवा अभी उपलब्ध नहीं है। बाद में कोशिश करें।';

  @override
  String get err_ai_budget_exhausted => 'स्मार्ट सुझाव अभी बंद हैं।';

  @override
  String get err_ai_disabled => 'स्मार्ट सुझाव बंद हैं।';

  @override
  String get err_ai_not_consented => 'यहाँ स्मार्ट सुझाव मंज़ूर नहीं हैं।';

  @override
  String get err_ai_output_invalid =>
      'स्मार्ट सुझाव नहीं मिला। दोबारा कोशिश करें।';

  @override
  String get err_mailbox_not_connected => 'मेलबॉक्स जुड़ा नहीं है।';

  @override
  String get err_email_domain_not_allowed =>
      'सिर्फ़ ATOL के मेलबॉक्स जुड़ सकते हैं।';

  @override
  String get err_language_not_supported =>
      'सिर्फ़ अंग्रेज़ी और हिंदी उपलब्ध हैं।';

  @override
  String get err_draft_already_sent => 'ईमेल पहले ही भेजा जा चुका है।';

  @override
  String get err_signed_url_invalid =>
      'यह डाउनलोड लिंक समाप्त हो गया है। दस्तावेज़ फिर खोलें।';

  @override
  String get err_maps_daily_cap_reached =>
      'आज की मैप सीमा पूरी हो गई। कल कोशिश करें।';

  @override
  String get err_ai_question_refused =>
      'इस सवाल का जवाब यहाँ नहीं दिया जा सकता।';

  @override
  String get err_audience_empty => 'इस ऑडियंस में कोई नहीं मिला।';

  @override
  String get err_legacy_token_not_found => 'यह टोकन पहचाना नहीं गया';

  @override
  String get err_legacy_token_unusable => 'यह टोकन इस्तेमाल नहीं हो सकता';

  @override
  String get err_legacy_disabled => 'लेगेसी इंटीग्रेशन बंद है';

  @override
  String get err_claim_not_stuck =>
      'यह अनुरोध अटका हुआ नहीं है: इसे किसी ने लिया नहीं, बदलाव पहले ही लागू हो चुका है, या इसे लिए 10 मिनट भी नहीं हुए।';

  @override
  String get err_flag_not_licensed =>
      'यह सुविधा बाद के चरण की है और अभी लाइसेंस में शामिल नहीं है, इसलिए इसे चालू नहीं किया जा सकता।';

  @override
  String get err_scope_request_closed =>
      'नई ज़रूरत का यह अनुरोध पहले ही बंद हो चुका है।';

  @override
  String get err_legacy_sync_not_retryable =>
      'सिर्फ़ असफल सिंक दोबारा चलाया जा सकता है';

  @override
  String get nav_profile => 'प्रोफ़ाइल';

  @override
  String get profile_title => 'मेरी प्रोफ़ाइल';

  @override
  String get profile_name => 'नाम';

  @override
  String get profile_mobile => 'मोबाइल नंबर';

  @override
  String get profile_email => 'ईमेल';

  @override
  String get profile_role => 'भूमिका';

  @override
  String get profile_designation => 'पद';

  @override
  String get profile_employee_code => 'कर्मचारी कोड';

  @override
  String get profile_firm => 'फ़र्म';

  @override
  String get profile_manager => 'रिपोर्टिंग मैनेजर';

  @override
  String get profile_backup => 'बैकअप';

  @override
  String get profile_delegate => 'प्रतिनिधि';

  @override
  String get profile_delegate_none => 'अभी कोई प्रतिनिधि नहीं';

  @override
  String profile_delegate_active(String name, String date) {
    return '$date तक $name आपकी जगह काम देख रहे हैं';
  }

  @override
  String get profile_branch => 'ब्रांच';

  @override
  String profile_delegate_covering(String name, String date) {
    return '$date तक आप $name की जगह काम देख रहे हैं';
  }

  @override
  String get profile_not_available => 'उपलब्ध नहीं';

  @override
  String get profile_devices => 'मेरे फ़ोन';

  @override
  String get profile_devices_hint => 'देखें कि आप कहाँ-कहाँ लॉगिन हैं';

  @override
  String profile_app_version(String version) {
    return 'ऐप वर्ज़न $version';
  }

  @override
  String get devices_title => 'मेरे फ़ोन';

  @override
  String get devices_this => 'यह फ़ोन';

  @override
  String get devices_unnamed => 'बिना नाम का फ़ोन';

  @override
  String devices_last_used(String when) {
    return 'आख़िरी बार इस्तेमाल: $when';
  }

  @override
  String devices_app_version(String version) {
    return 'ऐप $version';
  }

  @override
  String get devices_logout => 'इस फ़ोन को लॉगआउट करें';

  @override
  String devices_logout_title(String name) {
    return '$name को लॉगआउट करें?';
  }

  @override
  String get devices_logout_body =>
      'वह फ़ोन अगली बार नेट से जुड़ते ही लॉगआउट हो जाएगा।';

  @override
  String get devices_logout_done => 'फ़ोन लॉगआउट हो गया';

  @override
  String upgrade_required_version(String min) {
    return 'ज़रूरी वर्ज़न: $min';
  }

  @override
  String upgrade_current_version(String version) {
    return 'आपका वर्ज़न: $version';
  }

  @override
  String get upgrade_check_again => 'मैंने अपडेट कर लिया - फिर जाँचें';

  @override
  String get upgrade_still_old =>
      'अभी भी पुराना वर्ज़न है। ऐप अपडेट करके फिर कोशिश करें।';

  @override
  String state_last_updated(String time) {
    return 'सेव किया हुआ डेटा। आखिरी अपडेट $time';
  }

  @override
  String get state_partial_failed =>
      'कुछ आइटम लोड नहीं हो पाए। रीफ्रेश करने के लिए नीचे खींचें।';

  @override
  String get outbox_saved_will_send =>
      'सेव हो गया। इंटरनेट आने पर भेज दिया जाएगा।';

  @override
  String unit_vehicles(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count गाड़ियाँ',
      one: '1 गाड़ी',
    );
    return '$_temp0';
  }

  @override
  String get priority_urgent => 'ज़रूरी';

  @override
  String get priority_critical => 'बहुत ज़रूरी';

  @override
  String get req_list_title => 'आपके लिए रिक्वायरमेंट';

  @override
  String get req_empty_title => 'अभी कोई रिक्वायरमेंट नहीं';

  @override
  String get req_empty_body => 'नई रिक्वायरमेंट यहाँ दिखेंगी।';

  @override
  String get req_new => 'नई';

  @override
  String req_route(String from, String to) {
    return '$from से $to';
  }

  @override
  String req_more_lines(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '+$count और रूट',
      one: '+1 और रूट',
    );
    return '$_temp0';
  }

  @override
  String req_vehicles_of_type(int count, String type) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count गाड़ियाँ, $type',
      one: '1 गाड़ी, $type',
    );
    return '$_temp0';
  }

  @override
  String req_loading_on(String when) {
    return 'लोडिंग: $when';
  }

  @override
  String req_quote_by(String when) {
    return 'कोटेशन का समय: $when';
  }

  @override
  String get req_detail_title => 'रिक्वायरमेंट';

  @override
  String get req_quote_deadline => 'कोटेशन की आखिरी समय-सीमा';

  @override
  String get req_loading_point => 'लोडिंग की जगह';

  @override
  String get req_unloading_point => 'उतारने की जगह';

  @override
  String get req_remarks => 'टिप्पणी';

  @override
  String get req_my_vehicles => 'आपकी गाड़ियाँ';

  @override
  String get req_no_allocation =>
      'इस रिक्वायरमेंट में अभी आपको कोई गाड़ी नहीं मिली है।';

  @override
  String req_line_no(int n) {
    return 'रूट $n';
  }

  @override
  String req_weight_tonnes(String weight) {
    return 'वज़न: $weight टन';
  }

  @override
  String req_vehicle_no(int n) {
    return 'गाड़ी $n';
  }

  @override
  String get req_my_rate => 'आपका तय रेट';

  @override
  String get req_vehicle_number => 'गाड़ी नंबर';

  @override
  String get req_driver => 'ड्राइवर';

  @override
  String get req_reporting_time => 'रिपोर्टिंग का समय';

  @override
  String get req_details_needed => 'गाड़ी नंबर और ड्राइवर की जानकारी भेजें।';

  @override
  String get req_add_vehicle => 'गाड़ी और ड्राइवर जोड़ें';

  @override
  String get req_decline => 'यह गाड़ी नहीं दे सकते';

  @override
  String get req_decline_title => 'यह गाड़ी मना करें?';

  @override
  String get req_decline_body => 'ATOL यह गाड़ी किसी और से मँगवाएगा।';

  @override
  String get req_decline_confirm => 'हाँ, मना करें';

  @override
  String get req_decline_done => 'मना कर दिया';

  @override
  String get req_decline_queued => 'इंटरनेट आने पर मना करने की बात भेजी जाएगी।';

  @override
  String get req_vehicle_saved => 'गाड़ी की जानकारी भेज दी गई';

  @override
  String get req_vehicle_number_required => 'गाड़ी नंबर डालें';

  @override
  String get req_vehicle_number_invalid => 'सही नंबर डालें, जैसे MH04AB1234';

  @override
  String get req_driver_name => 'ड्राइवर का नाम';

  @override
  String get req_driver_name_required => 'ड्राइवर का नाम डालें';

  @override
  String get req_driver_mobile => 'ड्राइवर का मोबाइल नंबर';

  @override
  String get req_send_details => 'जानकारी भेजें';

  @override
  String get team_requirements_title => 'मेरी रिक्वायरमेंट';

  @override
  String get team_enquiries_title => 'इन्क्वायरी';

  @override
  String get team_kind_enquiry => 'इन्क्वायरी';

  @override
  String get team_kind_placement => 'प्लेसमेंट';

  @override
  String get team_empty_title => 'अभी कोई रिक्वायरमेंट नहीं';

  @override
  String get team_empty_body =>
      'आपकी ब्रांच की इन्क्वायरी और प्लेसमेंट यहाँ दिखेंगी।';

  @override
  String get fleet_title => 'अपनी गाड़ियाँ';

  @override
  String get fleet_set_available => 'खाली करें';

  @override
  String get fleet_set_on_trip => 'सफर में करें';

  @override
  String get fleet_set_maintenance => 'मरम्मत में करें';

  @override
  String get fleet_stale => 'काफी समय से अपडेट नहीं हुआ। कृपया देखें।';

  @override
  String get fleet_saved => 'स्थिति सेव हो गई';

  @override
  String get fleet_empty_title => 'अपनी कोई गाड़ी नहीं';

  @override
  String get fleet_empty_body => 'आपकी ब्रांच की गाड़ियाँ यहाँ दिखेंगी।';

  @override
  String get avail_title => 'मेरी गाड़ियाँ';

  @override
  String get avail_empty_title => 'अभी कोई गाड़ी नहीं';

  @override
  String get avail_empty_body =>
      'अपनी पहली गाड़ी जोड़ने के लिए \'गाड़ी जोड़ें\' दबाएँ। फिर ATOL आपको माल दे सकता है।';

  @override
  String get avail_none => 'इस गाड़ी के बारे में आपने ATOL को अभी नहीं बताया।';

  @override
  String get avail_set_free => 'खाली होने का समय बताएँ';

  @override
  String get avail_set_not => 'खाली नहीं';

  @override
  String avail_free_line(String at, String place) {
    return '$at से $place में खाली';
  }

  @override
  String get avail_blocked => 'यह गाड़ी रोकी गई है। ATOL ट्रैफिक को कॉल करें।';

  @override
  String get avail_form_title => 'गाड़ी कब खाली है?';

  @override
  String get avail_pin_label => 'जहाँ गाड़ी खाली है उस जगह का पिन कोड';

  @override
  String get avail_pin_helper => 'शहर अपने आप भर जाएगा।';

  @override
  String get avail_pin_needed => 'पहले 6 अंकों का पिन कोड भरें।';

  @override
  String get avail_when => 'कब से खाली';

  @override
  String get avail_date => 'तारीख';

  @override
  String get avail_time => 'समय';

  @override
  String get avail_save => 'सेव करें: गाड़ी खाली है';

  @override
  String get avail_saved => 'सेव हो गया। ATOL अब इसे देख सकता है।';

  @override
  String get avail_saved_not => 'सेव हो गया: गाड़ी खाली नहीं है।';

  @override
  String get enq_new_button => 'नई इन्क्वायरी';

  @override
  String get enq_new_title => 'इन्क्वायरी भेजें';

  @override
  String get enq_client => 'क्लाइंट';

  @override
  String get enq_from => 'कहाँ से';

  @override
  String get enq_to => 'कहाँ तक';

  @override
  String get enq_vehicle_type => 'गाड़ी का टाइप';

  @override
  String get enq_vehicles_count => 'गाड़ियों की संख्या';

  @override
  String get enq_fewer => 'एक कम';

  @override
  String get enq_more => 'एक ज़्यादा';

  @override
  String get enq_loading_time => 'लोडिंग की तारीख और समय';

  @override
  String get enq_remarks => 'टिप्पणी (ज़रूरी नहीं)';

  @override
  String get enq_required => 'यह चुनें';

  @override
  String get enq_location_hint => 'शहर का नाम, पुराना नाम या पिन';

  @override
  String get enq_pin_helper => 'पिन पता है? डालें, कहाँ से का शहर भर जाएगा।';

  @override
  String get enq_pin_no_location =>
      'इस पिन का शहर सूची में नहीं है। कहाँ से खुद चुनें।';

  @override
  String get enq_post_button => 'इन्क्वायरी भेजें';

  @override
  String get enq_post_now => 'अभी भेजें';

  @override
  String get enq_saved_not_posted =>
      'इन्क्वायरी सेव है पर अभी भेजी नहीं गई। अभी भेजें दबाएँ।';

  @override
  String get enq_duplicate_title => 'मिलती-जुलती इन्क्वायरी है';

  @override
  String get enq_duplicate_body =>
      'ऐसी ही इन्क्वायरी अभी भेजी जा चुकी है। इसे भी भेजें?';

  @override
  String enq_duplicate_body_numbers(String numbers) {
    return 'ऐसी ही इन्क्वायरी अभी भेजी जा चुकी है: $numbers। इसे भी भेजें?';
  }

  @override
  String get enq_no_vendor_body =>
      'इस रूट पर कोई वेंडर नहीं मिला। यह सिर्फ़ ब्रांच को जाएगी।';

  @override
  String get enq_confirm_title => 'कृपया पक्का करें';

  @override
  String get enq_post_anyway => 'हाँ, भेजें';

  @override
  String get enq_posted_title => 'इन्क्वायरी भेज दी गई';

  @override
  String get enq_done => 'हो गया';

  @override
  String get enq_post_another => 'एक और भेजें';

  @override
  String get enq_type_vehicles => 'गाड़ियाँ';

  @override
  String get enq_type_rfq => 'बड़ी इन्क्वायरी (RFQ)';

  @override
  String get enq_copy_previous => 'पिछली वाली कॉपी करें';

  @override
  String get enq_copy_title => 'पिछली इन्क्वायरी चुनें';

  @override
  String get enq_copy_empty =>
      'कॉपी करने के लिए अभी कोई पिछली इन्क्वायरी नहीं है।';

  @override
  String get enq_copy_empty_body =>
      'पहली इन्क्वायरी भेजें, फिर अगली बार उसे कॉपी कर सकेंगे।';

  @override
  String enq_copy_done(String number) {
    return '$number से कॉपी हुई। लोडिंग की तारीख़ और समय चुनें।';
  }

  @override
  String get enq_copy_keep_note =>
      'तारीख़ कॉपी नहीं होती। क्लाइंट की फ़ाइल भी कॉपी नहीं होती।';

  @override
  String get enq_attach_title => 'क्लाइंट का ईमेल या RFQ';

  @override
  String get enq_attach_pick => 'फ़ाइल जोड़ें';

  @override
  String get enq_attach_help => 'PDF, Excel, Word, ईमेल या फ़ोटो। 25 MB तक।';

  @override
  String get enq_attach_required => 'क्लाइंट का ईमेल या RFQ जोड़ें';

  @override
  String get enq_attach_type =>
      'इस तरह की फ़ाइल की अनुमति नहीं है। PDF, Excel, Word, ईमेल या फ़ोटो चुनें।';

  @override
  String get enq_attach_size => 'यह फ़ाइल 25 MB से बड़ी है।';

  @override
  String get enq_attach_empty => 'यह फ़ाइल खाली है।';

  @override
  String get enq_attach_remove => 'फ़ाइल हटाएँ';

  @override
  String get enq_attach_uploading => 'फ़ाइल भेजी जा रही है...';

  @override
  String get enq_attach_gone =>
      'एक फ़ाइल अब इस फ़ोन में नहीं है। उसे दोबारा जोड़ें।';

  @override
  String get enq_branches_only_title => 'सिर्फ़ ATOL ब्रांच को जाएगी';

  @override
  String get enq_branches_only_body =>
      'RFQ ब्रोकर या गाड़ी मालिक को कभी नहीं भेजी जाती।';

  @override
  String get enq_summary => 'संक्षेप में बताएँ';

  @override
  String get enq_draft_restored => 'आपका सेव किया ड्राफ़्ट वापस आ गया।';

  @override
  String get enq_draft_discard => 'ड्राफ़्ट हटाएँ';

  @override
  String get enq_draft_kept =>
      'इस फ़ोन में सेव है। इंटरनेट से जुड़कर पोस्ट दबाएँ।';

  @override
  String get enq_duplicate_list => 'मिलती-जुलती इन्क्वायरी';

  @override
  String enq_duplicate_owner(String name) {
    return 'मालिक: $name';
  }

  @override
  String enq_duplicate_hidden(int count) {
    return '$count और ऐसी ब्रांच में हैं जिन्हें आप नहीं खोल सकते।';
  }

  @override
  String get enq_duplicate_reason => 'दोबारा क्यों भेज रहे हैं?';

  @override
  String get enq_duplicate_reason_short => 'कारण लिखें।';

  @override
  String get picker_search => 'खोजें';

  @override
  String get picker_no_results => 'कुछ नहीं मिला';

  @override
  String get picker_no_results_body => 'दूसरी स्पेलिंग से खोजें।';

  @override
  String get pin_label => 'पिन कोड';

  @override
  String pin_found(String city, String district, String state) {
    return '$city, $district, $state';
  }

  @override
  String get pin_offline_unknown =>
      'इंटरनेट नहीं है और यह पिन फ़ोन में सेव नहीं है।';

  @override
  String get push_title => 'नोटिफिकेशन';

  @override
  String get push_headline => 'नई रिक्वायरमेंट समय पर पाएँ';

  @override
  String get push_body =>
      'नोटिफिकेशन चालू करें ताकि ATOL आपको नई रिक्वायरमेंट और समय-सीमा बता सके। यह फ़ोन की सेटिंग में कभी भी बदल सकते हैं।';

  @override
  String get push_point_new => 'आपके लिए नई रिक्वायरमेंट';

  @override
  String get push_point_deadline => 'कोटेशन का समय खत्म होने वाला है';

  @override
  String get push_point_quiet => 'फालतू मैसेज नहीं। सिर्फ़ ज़रूरी बातें।';

  @override
  String get push_allow => 'नोटिफिकेशन चालू करें';

  @override
  String get push_not_now => 'अभी नहीं';

  @override
  String get push_channel_requirements => 'ज़रूरतें';

  @override
  String get push_channel_critical => 'ज़रूरी ज़रूरतें';

  @override
  String get err_confirmation_required => 'जारी रखने के लिए पुष्टि करें।';

  @override
  String get err_pin_not_found => 'यह पिन नहीं मिला।';

  @override
  String get err_invalid_pin => '6 अंकों का पिन कोड डालें।';

  @override
  String get err_qty_exceeds_remaining =>
      'इस लाइन में इतनी गाड़ियाँ बाकी नहीं हैं।';

  @override
  String get err_qty_exceeds_required =>
      'ज़रूरत से ज़्यादा गाड़ियाँ माँगी गई हैं।';

  @override
  String get err_vendor_not_recipient =>
      'इस वेंडर को आवश्यकता भेजी नहीं गई थी।';

  @override
  String get err_not_own_fleet => 'यह गाड़ी आपकी अपनी गाड़ियों में नहीं है।';

  @override
  String get err_invalid_date_range =>
      'खत्म होने का समय शुरू के बाद का होना चाहिए।';

  @override
  String get err_invalid_mobile => '10 अंकों का सही मोबाइल नंबर डालें।';

  @override
  String get err_invalid_reg_no => 'सही गाड़ी नंबर डालें, जैसे MH04AB1234।';

  @override
  String get err_loading_time_passed => 'लोडिंग का समय निकल चुका है।';

  @override
  String get err_vehicle_not_available => 'यह गाड़ी उपलब्ध नहीं है।';

  @override
  String get err_ref_not_found => 'चुनी हुई कोई चीज़ अब मौजूद नहीं है।';

  @override
  String get err_role_in_use =>
      'इस रोल पर अभी लोग हैं। पहले उनसे यह रोल हटाएँ।';

  @override
  String get err_role_self_edit_forbidden =>
      'आप अपने स्वयं के रोल के अधिकार नहीं बदल सकते। किसी अन्य एडमिन से कहें।';

  @override
  String get err_privilege_escalation_forbidden =>
      'आप केवल वही अधिकार दे सकते हैं जो आपके पास स्वयं हैं।';

  @override
  String get err_system_role_protected =>
      'यह सिस्टम रोल है। इस बदलाव से लोग लॉक हो जाएँगे, इसलिए यह नहीं हो सकता।';

  @override
  String get err_dependencies_exist =>
      'यह अभी इस्तेमाल में है, इसलिए बंद नहीं हो सकता। पहले इससे जुड़ी चीज़ें हटाएँ या बदलें।';

  @override
  String get err_branch_has_employees =>
      'इस ब्रांच में अभी कर्मचारी हैं। पहले उन्हें किसी दूसरी ब्रांच में भेजें।';

  @override
  String get err_level_in_use =>
      'इस वर्टिकल में इस स्तर पर अभी लोग हैं। पहले उन्हें हटाएँ, फिर इसे बंद करें।';

  @override
  String get err_level_locked => 'स्तर 1 और 2 बंद नहीं किए जा सकते।';

  @override
  String get err_reporting_loop =>
      'इस रिपोर्टिंग से बात घूमकर उसी व्यक्ति तक आ जाएगी। कोई और मैनेजर चुनें।';

  @override
  String get err_delegation_overlap =>
      'इन तारीखों के लिए इस व्यक्ति का प्रतिनिधि पहले से तय है।';

  @override
  String get err_alias_taken => 'यह दूसरा नाम पहले से किसी और जगह का है।';

  @override
  String get err_similar_exists => 'इससे मिलती-जुलती एंट्री पहले से मौजूद है।';

  @override
  String get err_import_has_errors =>
      'फ़ाइल में अभी भी गलतियाँ हैं। उन्हें ठीक करके फिर अपलोड करें।';

  @override
  String get err_import_prerequisite_missing =>
      'पहले पिछले मास्टर लोड करें, फिर यह इम्पोर्ट करें।';

  @override
  String get err_import_file_invalid =>
      'फ़ाइल पढ़ी नहीं जा सकी। ATOL टेम्पलेट इस्तेमाल करें।';

  @override
  String get common_back => 'वापस जाएँ';

  @override
  String get rate_voice_tooltip => 'रेट बोलकर बताएँ';

  @override
  String get rate_voice_stop => 'सुनना बंद करें';

  @override
  String get rate_voice_listening =>
      'सुन रहे हैं। रेट बोलिए, जैसे \"पंद्रह हज़ार\"।';

  @override
  String get rate_voice_heard => 'यह सुना। रेट एक बार देख लें।';

  @override
  String get rate_voice_not_understood =>
      'समझ नहीं आया। रेट फिर से बोलें या लिखें।';

  @override
  String get rate_voice_unavailable =>
      'इस फ़ोन पर बोलकर लिखना नहीं चल रहा। रेट लिखें।';

  @override
  String get voice_mic_blocked =>
      'माइक्रोफ़ोन बंद है। रेट बोलने के लिए सेटिंग में इसे चालू करें।';

  @override
  String get logout_unsent_title => 'न भेजे गए काम';

  @override
  String logout_unsent_body(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count न भेजे गए काम हट जाएंगे। फिर भी लॉगआउट करें?',
      one: '1 न भेजा गया काम हट जाएगा। फिर भी लॉगआउट करें?',
    );
    return '$_temp0';
  }

  @override
  String rate_words(String words) {
    return 'शब्दों में: $words रुपये';
  }

  @override
  String get quote_title => 'आपका कोटेशन';

  @override
  String get quote_edit_title => 'कोटेशन बदलें';

  @override
  String get quote_now => 'कोटेशन भेजें';

  @override
  String get quote_rate_label => 'हर गाड़ी का रेट (₹)';

  @override
  String get quote_rate_required => 'रेट अंकों में लिखें';

  @override
  String get quote_rate_too_high => 'यह रेट बहुत ज़्यादा है। एक बार देख लें।';

  @override
  String get quote_qty_label => 'कितनी गाड़ी दे सकते हैं';

  @override
  String get quote_qty_less => 'एक कम';

  @override
  String get quote_qty_more => 'एक ज़्यादा';

  @override
  String get quote_availability_label => 'गाड़ी कब मिलेगी';

  @override
  String get quote_avail_now => 'आज खाली';

  @override
  String get quote_avail_later => 'दूसरी तारीख';

  @override
  String get quote_avail_date => 'तारीख चुनें';

  @override
  String get quote_avail_time => 'समय चुनें';

  @override
  String get quote_date_required => 'तारीख चुनें';

  @override
  String get quote_remarks_label => 'टिप्पणी (ज़रूरी नहीं)';

  @override
  String get quote_pick_line => 'किस गाड़ी की लाइन';

  @override
  String quote_last_rate(String rate, String date) {
    return 'इस रूट पर आपका पिछला रेट: $rate ($date)';
  }

  @override
  String quote_revision(int n) {
    return '$n बार बदला गया';
  }

  @override
  String get quote_submit => 'कोटेशन भेजें';

  @override
  String get quote_save => 'बदलाव सेव करें';

  @override
  String get quote_withdraw => 'कोटेशन वापस लें';

  @override
  String get quote_not_available => 'गाड़ी नहीं दे सकते';

  @override
  String get quote_confirm_title => 'यह कोटेशन भेजें?';

  @override
  String quote_confirm_body(String rate, int qty, String route) {
    return '$rate हर गाड़ी, $qty गाड़ी, $route। भेजें?';
  }

  @override
  String get quote_confirm_yes => 'हाँ, भेजें';

  @override
  String get quote_sent => 'कोटेशन भेज दिया गया';

  @override
  String get quote_updated => 'कोटेशन बदल दिया गया';

  @override
  String get quote_decline_title => 'गाड़ी नहीं दे सकते?';

  @override
  String get quote_decline_body =>
      'हम ATOL को बता देंगे कि आप इस रिक्वायरमेंट के लिए गाड़ी नहीं दे सकते।';

  @override
  String get quote_decline_yes => 'हाँ, नहीं दे सकते';

  @override
  String get quote_declined_done => 'ATOL को बता दिया गया';

  @override
  String get quote_withdraw_title => 'यह कोटेशन वापस लें?';

  @override
  String get quote_withdraw_body =>
      'ATOL को आपका रेट नहीं दिखेगा। कोटेशन का समय खत्म होने तक आप नया कोटेशन भेज सकते हैं।';

  @override
  String get quote_withdraw_yes => 'वापस लें';

  @override
  String get quote_withdraw_keep => 'रहने दें';

  @override
  String get quote_withdrawn_done => 'कोटेशन वापस ले लिया गया';

  @override
  String get quote_not_sent_body =>
      'आपका कोटेशन इस फ़ोन में सेव है। नेटवर्क आने पर अपने आप जाएगा।';

  @override
  String get quote_cancel_unsent => 'रद्द करें और फिर से लिखें';

  @override
  String get quotes_title => 'मेरे कोटेशन';

  @override
  String get quotes_filter_all => 'सभी';

  @override
  String get quotes_filter_pending => 'जवाब बाकी';

  @override
  String get quotes_filter_selected => 'चुना गया';

  @override
  String get quotes_filter_not_selected => 'नहीं चुना गया';

  @override
  String get quotes_empty_title => 'अभी कोई कोटेशन नहीं';

  @override
  String get quotes_empty_body => 'आप जो कोटेशन भेजेंगे वे यहाँ दिखेंगे।';

  @override
  String get quotes_requirement_unknown => 'रिक्वायरमेंट';

  @override
  String quotes_vehicles_offered(int n) {
    return '$n गाड़ी दी';
  }

  @override
  String quotes_sent_on(String when) {
    return 'भेजा: $when';
  }

  @override
  String quotes_edit_until(String when) {
    return '$when तक बदल सकते हैं';
  }

  @override
  String get quotes_unsent_title => 'नया कोटेशन';

  @override
  String get assist_title => 'वेंडर का रेट दर्ज करें';

  @override
  String get assist_vendor_label => 'वेंडर';

  @override
  String get assist_pick_vendor => 'वेंडर चुनें';

  @override
  String get assist_vendor_required => 'वेंडर चुनें';

  @override
  String get assist_source_label => 'रेट कैसे मिला';

  @override
  String get assist_source_phone => 'फ़ोन कॉल';

  @override
  String get assist_source_whatsapp => 'WhatsApp जवाब';

  @override
  String get assist_note_label => 'कॉल का नोट (ज़रूरी नहीं)';

  @override
  String get assist_save => 'रेट सेव करें';

  @override
  String get assist_confirm_title => 'यह रेट सेव करें?';

  @override
  String assist_confirm_body(String vendor, String rate, int qty) {
    return '$vendor: $rate हर गाड़ी, $qty गाड़ी। सेव करें?';
  }

  @override
  String get assist_confirm_yes => 'हाँ, सेव करें';

  @override
  String get assist_saved => 'रेट सेव हो गया';

  @override
  String get tasks_title => 'काम';

  @override
  String get tasks_mine => 'मेरे काम';

  @override
  String get tasks_team => 'मेरी टीम';

  @override
  String get tasks_filter_flagged => 'सिर्फ़ जो किसी और को देने हैं';

  @override
  String get task_flagged_note =>
      'इस काम के मालिक चले गए हैं या दूसरी जगह चले गए हैं। मैनेजर इसे किसी और को दें।';

  @override
  String get tasks_empty_title => 'कोई काम नहीं';

  @override
  String get tasks_empty_body => 'नए काम यहाँ दिखेंगे।';

  @override
  String tasks_overdue_count(int n) {
    return '$n में देर हो गई';
  }

  @override
  String get task_detail_title => 'काम';

  @override
  String get task_acknowledge => 'देख लिया';

  @override
  String get task_acknowledged => 'काम स्वीकार किया';

  @override
  String task_assigned_to(String name) {
    return 'किसके पास: $name';
  }

  @override
  String task_left(String time) {
    return '$time बाकी';
  }

  @override
  String task_late_by(String time) {
    return '$time की देर';
  }

  @override
  String task_due_at(String when) {
    return 'आख़िरी समय: $when';
  }

  @override
  String task_dur_dh(int d, int h) {
    return '$d दिन $h घंटे';
  }

  @override
  String task_dur_hm(int h, int m) {
    return '$h घंटे $m मिनट';
  }

  @override
  String task_dur_m(int m) {
    return '$m मिनट';
  }

  @override
  String get task_dur_lt1 => '1 मिनट से कम';

  @override
  String get task_owner => 'किसका काम';

  @override
  String get task_branch => 'ब्रांच';

  @override
  String get task_need_help => 'मदद चाहिए';

  @override
  String get task_help_title => 'मदद माँगें';

  @override
  String get task_help_reason => 'मदद क्यों चाहिए';

  @override
  String get task_help_send => 'भेजें';

  @override
  String get task_help_sent => 'आपके मैनेजर को बता दिया गया';

  @override
  String get task_escalation_steps => 'ऊपर भेजे गए कदम';

  @override
  String get task_no_escalation => 'अभी ऊपर नहीं भेजा गया';

  @override
  String task_sent_to(String name) {
    return '$name को भेजा';
  }

  @override
  String task_fired_at(String when) {
    return 'समय: $when';
  }

  @override
  String task_step_acknowledged(String name) {
    return '$name ने देख लिया';
  }

  @override
  String get task_step_waiting => 'देखा जाना बाकी';

  @override
  String get task_escalation_ack => 'मैंने देख लिया';

  @override
  String get task_escalation_acknowledged => 'स्वीकार किया';

  @override
  String get task_type_branch_ack => 'नई रिक्वायरमेंट देखें';

  @override
  String get task_type_quote_collection => 'कोटेशन इकट्ठा करें';

  @override
  String get task_type_rate_to_client => 'क्लाइंट को रेट भेजें';

  @override
  String get task_type_placement_confirm => 'गाड़ी पक्की करें';

  @override
  String get task_type_email_reply => 'ईमेल का जवाब दें';

  @override
  String get task_type_wa_reply => 'WhatsApp पर जवाब दें';

  @override
  String get task_type_promise_followup => 'वादे की याद दिलाएँ';

  @override
  String get task_type_approval => 'मंज़ूरी';

  @override
  String get task_type_general => 'काम';

  @override
  String get task_reason_ack_overdue => 'समय पर देखा नहीं गया';

  @override
  String get task_reason_quote_overdue => 'कोटेशन आने में देर';

  @override
  String get task_reason_rate_not_updated => 'रेट अपडेट नहीं हुआ';

  @override
  String get task_reason_confirm_overdue => 'गाड़ी पक्की होने में देर';

  @override
  String get task_reason_email_sla => 'ईमेल का जवाब समय पर नहीं गया';

  @override
  String get task_reason_failed_placement => 'प्लेसमेंट असफल';

  @override
  String get task_reason_manual => 'मालिक ने मदद माँगी';

  @override
  String get wa_title => 'WhatsApp';

  @override
  String get wa_empty_title => 'आपके पास कोई बातचीत नहीं';

  @override
  String get wa_empty_body => 'आपको सौंपे गए संदेश यहाँ दिखेंगे।';

  @override
  String get wa_not_connected_title => 'WhatsApp अभी जुड़ा नहीं है';

  @override
  String get wa_not_connected_body =>
      'WhatsApp अभी जुड़ा नहीं है। जुड़ने के बाद संदेश यहाँ दिखेंगे।';

  @override
  String get wa_unknown_contact => 'यह नंबर वेंडर लिस्ट में नहीं है';

  @override
  String get wa_media_message => 'फ़ोटो या फ़ाइल';

  @override
  String wa_unread(int n) {
    return '$n नए';
  }

  @override
  String get wa_window_open => 'जवाब दे सकते हैं';

  @override
  String get wa_window_closed_chip => 'सिर्फ़ टेम्पलेट';

  @override
  String get wa_no_messages => 'अभी कोई संदेश नहीं';

  @override
  String get wa_reply_hint => 'जवाब लिखें';

  @override
  String get wa_send => 'भेजें';

  @override
  String get wa_quick_replies => 'जल्दी वाले जवाब';

  @override
  String get wa_no_quick_replies => 'कोई जल्दी वाला जवाब सेव नहीं है।';

  @override
  String get wa_send_template => 'मंज़ूर टेम्पलेट भेजें';

  @override
  String get wa_template_title => 'टेम्पलेट चुनें';

  @override
  String get wa_template_hint =>
      '24 घंटे का समय खत्म हो गया है। अब सिर्फ़ मंज़ूर टेम्पलेट भेजा जा सकता है।';

  @override
  String get wa_template_none_title => 'कोई टेम्पलेट उपलब्ध नहीं';

  @override
  String get wa_template_none_body =>
      'मंज़ूर टेम्पलेट नहीं मिला। एडमिन से पूछें।';

  @override
  String get wa_template_forbidden_body =>
      'आप टेम्पलेट की लिस्ट नहीं देख सकते। एडमिन से पूछें।';

  @override
  String get wa_template_value_required => 'यह भरना ज़रूरी है';

  @override
  String get wa_template_send => 'टेम्पलेट भेजें';

  @override
  String get wa_template_sent => 'टेम्पलेट भेज दिया गया';

  @override
  String get notif_title => 'सूचनाएँ';

  @override
  String get notif_mark_all_read => 'सब देख लिया';

  @override
  String notif_bell_unread(int n) {
    return 'सूचनाएँ, $n नई';
  }

  @override
  String get notif_new => 'नया';

  @override
  String get notif_acknowledge => 'देख लिया';

  @override
  String get notif_acknowledged => 'स्वीकार किया';

  @override
  String get notif_empty_title => 'कोई सूचना नहीं';

  @override
  String get notif_empty_body => 'नई सूचनाएँ यहाँ दिखेंगी।';

  @override
  String get notif_generic_title => 'नई सूचना';

  @override
  String get notif_type_requirement_posted => 'नई रिक्वायरमेंट';

  @override
  String get notif_type_requirement_updated => 'रिक्वायरमेंट बदली';

  @override
  String get notif_type_requirement_cancelled => 'रिक्वायरमेंट रद्द';

  @override
  String get notif_type_quote_received => 'कोटेशन आया';

  @override
  String get notif_type_quote_revised => 'कोटेशन बदला गया';

  @override
  String get notif_type_quote_withdrawn => 'कोटेशन वापस लिया गया';

  @override
  String get notif_type_quote_not_selected => 'कोटेशन नहीं चुना गया';

  @override
  String get notif_type_quote_selected => 'कोटेशन चुना गया';

  @override
  String get notif_type_placement_failed => 'प्लेसमेंट असफल';

  @override
  String get notif_type_task_assigned => 'आपके लिए नया काम';

  @override
  String get notif_type_task_reassigned => 'काम दूसरे को सौंपा गया';

  @override
  String get notif_type_task_ack_overdue => 'काम देखा नहीं गया';

  @override
  String get notif_type_escalation_raised => 'आपके पास ऊपर भेजा गया';

  @override
  String get notif_type_escalation_acknowledged =>
      'ऊपर भेजा गया काम देख लिया गया';

  @override
  String get notif_type_approval_requested => 'मंज़ूरी चाहिए';

  @override
  String get notif_type_approval_decided => 'मंज़ूरी पर फ़ैसला हुआ';

  @override
  String get notif_type_wa_reply_overdue => 'WhatsApp जवाब में देर';

  @override
  String get notif_type_email_assigned => 'ईमेल आपको सौंपा गया';

  @override
  String get notif_type_summary_daily => 'आज की ब्रीफिंग';

  @override
  String get notif_wa_template_blocked_title => 'WhatsApp टेम्पलेट रुका';

  @override
  String notif_wa_template_blocked_body(String template, String status) {
    return 'टेम्पलेट $template की स्थिति: $status। सिर्फ़ मंज़ूर टेम्पलेट भेजे जा सकते हैं।';
  }

  @override
  String get notif_wa_template_variable_missing_title => 'WhatsApp संदेश रुका';

  @override
  String notif_wa_template_variable_missing_body(
    String template,
    String variable,
  ) {
    return 'टेम्पलेट $template में $variable की जानकारी चाहिए।';
  }

  @override
  String get notif_wa_template_status_title => 'WhatsApp टेम्पलेट की जानकारी';

  @override
  String notif_wa_template_status_body(
    String code,
    String language,
    String status,
  ) {
    return 'टेम्पलेट $code ($language) अब $status है।';
  }

  @override
  String get notif_wa_template_category_title =>
      'WhatsApp टेम्पलेट की श्रेणी बदली';

  @override
  String notif_wa_template_category_body(
    String code,
    String language,
    String category,
  ) {
    return 'टेम्पलेट $code ($language) अब $category है। संदेश का खर्च देखें।';
  }

  @override
  String notif_wa_quality_title(String rating) {
    return 'WhatsApp नंबर की क्वालिटी: $rating';
  }

  @override
  String notif_wa_quality_body(String rating) {
    return 'WhatsApp नंबर की क्वालिटी रेटिंग $rating है। संदेशों की संख्या और बंद कराने वालों को देखें।';
  }

  @override
  String get notif_wa_budget_80_title => 'WhatsApp बजट का 80% खर्च हुआ';

  @override
  String get notif_wa_budget_100_title => 'WhatsApp बजट पूरा खर्च हुआ';

  @override
  String notif_wa_budget_body(String month, String percent) {
    return '$month: खर्च महीने के बजट का $percent% हो गया है।';
  }

  @override
  String get notif_wa_account_title => 'WhatsApp खाते की जानकारी';

  @override
  String notif_wa_account_body(String event) {
    return 'Meta ने बताया: $event।';
  }

  @override
  String get notif_wa_message_assigned_title => 'नया WhatsApp संदेश';

  @override
  String get notif_wa_message_assigned_body =>
      'एक WhatsApp बातचीत आपको सौंपी गई है।';

  @override
  String get notif_wa_conversation_assigned_title =>
      'WhatsApp बातचीत आपको सौंपी गई';

  @override
  String get notif_wa_conversation_assigned_body =>
      'जवाब देने के लिए इनबॉक्स खोलें।';

  @override
  String get notif_message_failed_title => 'संदेश नहीं पहुँचा';

  @override
  String notif_message_failed_body(String code) {
    return 'आपका भेजा संदेश नहीं पहुँचा (कोड $code)।';
  }

  @override
  String get translate_to_hindi => 'हिन्दी में अनुवाद करें';

  @override
  String get translate_to_english => 'अंग्रेज़ी में अनुवाद करें';

  @override
  String get translate_hide => 'अनुवाद छिपाएँ';

  @override
  String get translate_suggestion => 'अनुवाद (सुझाव है, कृपया जाँच लें)';

  @override
  String get kpi_title => 'मुख्य आँकड़े';

  @override
  String kpi_period(String from, String to) {
    return '$from से $to तक के आँकड़े';
  }

  @override
  String get kpi_open_enquiries => 'खुली इन्क्वायरी';

  @override
  String get kpi_open_placements => 'खुले प्लेसमेंट';

  @override
  String get kpi_enquiries_received => 'मिली इन्क्वायरी';

  @override
  String get kpi_enquiry_conversion => 'बिज़नेस में बदली इन्क्वायरी';

  @override
  String get kpi_placement_success => 'सफल प्लेसमेंट';

  @override
  String kpi_pct(String value) {
    return '$value%';
  }

  @override
  String get kpi_on_target => 'लक्ष्य पूरा';

  @override
  String get kpi_below_target => 'लक्ष्य से कम';

  @override
  String get funnel_enquiry_title => 'इन्क्वायरी फ़नल';

  @override
  String get funnel_placement_title => 'प्लेसमेंट फ़नल';

  @override
  String get funnel_received => 'मिली';

  @override
  String get funnel_good_rate => 'अच्छा रेट मिला';

  @override
  String get funnel_rate_in_time => 'रेट समय पर भेजा';

  @override
  String get funnel_rate_not_updated => 'रेट अपडेट नहीं';

  @override
  String get funnel_converted => 'बिज़नेस में बदली';

  @override
  String get funnel_requested => 'माँगे गए';

  @override
  String get funnel_placed => 'गाड़ी लग गई';

  @override
  String get funnel_partial => 'कुछ गाड़ियाँ तय';

  @override
  String get funnel_failed => 'नहीं लग पाई';

  @override
  String get funnel_open => 'अभी खुले';

  @override
  String get red_title => 'अभी ध्यान चाहिए';

  @override
  String get red_escalations => 'दूसरे स्तर तक ऊपर भेजे गए';

  @override
  String get red_rate_not_updated => 'रेट अपडेट नहीं';

  @override
  String get red_overdue_placements => 'समय निकल चुके प्लेसमेंट';

  @override
  String get red_other => 'ध्यान चाहिए';

  @override
  String get red_none => 'कुछ भी देर से नहीं है। सब ठीक है।';

  @override
  String red_more(int count) {
    return '$count और';
  }

  @override
  String red_since(String time) {
    return '$time से इंतज़ार में';
  }

  @override
  String get briefing_title => 'आज की ब्रीफिंग';

  @override
  String get briefing_offline =>
      'इंटरनेट नहीं है और फ़ोन में सेव की हुई ब्रीफिंग नहीं है। इंटरनेट आने पर यह दिखेगी।';

  @override
  String get briefing_unavailable =>
      'ब्रीफिंग अभी उपलब्ध नहीं है। नीचे के आँकड़े ठीक हैं।';

  @override
  String get briefing_not_ready => 'आज की ब्रीफिंग अभी तैयार नहीं है।';

  @override
  String get briefing_source_ai =>
      'आँकड़ों से AI की मदद से लिखी गई। कृपया जाँच लें।';

  @override
  String get briefing_source_plain => 'आज के आँकड़ों की सीधी सूची।';

  @override
  String get briefing_read_all => 'पूरा पढ़ें';

  @override
  String get briefing_show_less => 'कम दिखाएँ';

  @override
  String get email_card_title => 'बिना जवाब के ईमेल';

  @override
  String email_unanswered_count(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count ईमेल जवाब के इंतज़ार में',
      one: '1 ईमेल जवाब के इंतज़ार में',
      zero: 'कोई ईमेल जवाब के बिना नहीं',
    );
    return '$_temp0';
  }

  @override
  String get email_overdue => 'देर हो गई';

  @override
  String get email_urgent => 'ज़रूरी';

  @override
  String get email_waiting => 'जवाब बाकी';

  @override
  String email_reply_due(String time) {
    return 'जवाब देने का समय: $time';
  }

  @override
  String get email_not_connected_title => 'ईमेल जुड़ा नहीं है';

  @override
  String get email_not_connected =>
      'ईमेल अभी चालू नहीं है। बाकी सब चल रहा है। मेलबॉक्स जोड़ने के लिए एडमिन से कहें।';

  @override
  String get email_list_title => 'बिना जवाब के ईमेल';

  @override
  String get email_filter_all => 'सभी';

  @override
  String get email_empty_title => 'कोई ईमेल बाकी नहीं';

  @override
  String get email_empty_body => 'हर ईमेल का जवाब जा चुका है।';

  @override
  String get email_thread_title => 'ईमेल का सार';

  @override
  String email_owner(String name) {
    return 'ज़िम्मेदार: $name';
  }

  @override
  String email_message_count(String count) {
    return 'इस ईमेल में $count संदेश';
  }

  @override
  String get email_summary_title => 'सार';

  @override
  String get email_summary_note => 'AI ने लिखा। यह सुझाव है, कृपया जाँच लें।';

  @override
  String get email_summary_none => 'अभी सार नहीं है। पाने के लिए बटन दबाएँ।';

  @override
  String get email_summarise => 'इस ईमेल का सार बनाएँ';

  @override
  String get email_summarise_again => 'दोबारा सार बनाएँ';

  @override
  String get email_last_message => 'सबसे नया संदेश';

  @override
  String get email_reply_on_web =>
      'जवाब देने या सौंपने के लिए वेब पोर्टल इस्तेमाल करें।';

  @override
  String get finder_title => 'वेंडर खोजें';

  @override
  String get finder_route => 'रूट';

  @override
  String get finder_period_this_month => 'इस महीने';

  @override
  String finder_period_months(int count) {
    return '$count महीने';
  }

  @override
  String get finder_start_title => 'रूट और गाड़ी चुनें';

  @override
  String get finder_start_body =>
      'पहले काम कर चुके वेंडर, सबसे सस्ते पहले, यहाँ दिखेंगे।';

  @override
  String get finder_empty_title => 'इस रूट पर कोई वेंडर नहीं मिला';

  @override
  String get finder_empty_body =>
      'लंबी अवधि चुनकर देखें, या रिक्वायरमेंट से वेंडर ढूँढें।';

  @override
  String get finder_lowest => 'सबसे कम';

  @override
  String get finder_average => 'औसत';

  @override
  String get finder_last => 'पिछला';

  @override
  String finder_trips(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count फेरे',
      one: '1 फेरा',
    );
    return '$_temp0';
  }

  @override
  String finder_last_trip(String date) {
    return 'आखिरी फेरा $date';
  }

  @override
  String finder_score(int score) {
    return 'स्कोर $score';
  }

  @override
  String get finder_nearby => 'पास का रूट';

  @override
  String finder_nearby_via(String route) {
    return 'पास का रूट: $route';
  }

  @override
  String get finder_low_sample => 'कम फेरे, सोचकर भरोसा करें';

  @override
  String get finder_call => 'कॉल करें';

  @override
  String get finder_whatsapp => 'WhatsApp';

  @override
  String get finder_no_phone => 'इस वेंडर का फ़ोन नंबर सेव नहीं है।';

  @override
  String get finder_wa_opted_out =>
      'इस वेंडर ने WhatsApp संदेश बंद करा दिए हैं।';

  @override
  String get finder_wa_no_number => 'इस वेंडर का WhatsApp नंबर सेव नहीं है।';

  @override
  String get finder_no_number => 'इस वेंडर के लिए खोलने को कोई नंबर नहीं है।';

  @override
  String get finder_cannot_open => 'इस फ़ोन में कॉल या WhatsApp नहीं खुल पाया।';

  @override
  String get finder_needs_internet =>
      'यहाँ से कॉल करने के लिए इंटरनेट चाहिए। हर कॉल दर्ज होती है।';

  @override
  String get outbox_title => 'न भेजे गए काम';

  @override
  String get outbox_empty_title => 'सब कुछ भेजा जा चुका है';

  @override
  String get outbox_empty_body => 'इस फ़ोन में कुछ भी भेजना बाकी नहीं है।';

  @override
  String get outbox_send_now => 'अभी भेजें';

  @override
  String get outbox_discard => 'हटाएँ';

  @override
  String get outbox_discard_title => 'यह काम हटाएँ?';

  @override
  String get outbox_discard_body =>
      'यह भेजा नहीं जाएगा। इसे वापस नहीं लाया जा सकता।';

  @override
  String get outbox_waiting_title => 'भेजा नहीं गया - इंटरनेट आने पर भेजेंगे';

  @override
  String get outbox_waiting_offline =>
      'इंटरनेट नहीं है। यह अपने आप, सिर्फ़ एक बार भेजा जाएगा।';

  @override
  String get outbox_failed_title => 'भेज नहीं पाए';

  @override
  String get outbox_failed_generic =>
      'सर्वर ने इसे नहीं लिया। दोबारा कोशिश दबाएँ।';

  @override
  String get outbox_conflict_title => 'भेजने से पहले ही बंद हो गया';

  @override
  String get outbox_kind_quote => 'कोटेशन';

  @override
  String get outbox_kind_quote_change => 'कोटेशन में बदलाव';

  @override
  String get outbox_kind_quote_withdraw => 'कोटेशन वापस लेना';

  @override
  String get outbox_kind_quote_decline => 'कोटेशन से मना';

  @override
  String get outbox_kind_task_ack => 'काम स्वीकार किया';

  @override
  String get outbox_kind_task_escalate => 'काम ऊपर भेजा';

  @override
  String get outbox_kind_fleet => 'गाड़ी की स्थिति';

  @override
  String get outbox_kind_availability => 'गाड़ी खाली होने की जानकारी';

  @override
  String get outbox_kind_wa_reply => 'WhatsApp जवाब';

  @override
  String get outbox_kind_enquiry => 'इन्क्वायरी';

  @override
  String get outbox_kind_language => 'भाषा की सेटिंग';

  @override
  String get outbox_kind_other => 'अपडेट';

  @override
  String get note_voice_tooltip => 'बोलकर लिखें';

  @override
  String get note_voice_listening => 'सुन रहे हैं। अपनी बात बोलें।';

  @override
  String get note_voice_heard => 'यह सुना। कृपया लिखा हुआ जाँच लें।';

  @override
  String get note_voice_not_understood =>
      'कुछ सुनाई नहीं दिया। फिर से बोलें या टाइप करें।';

  @override
  String get note_voice_unavailable =>
      'इस फ़ोन में आवाज़ से लिखना उपलब्ध नहीं है। कृपया टाइप करें।';

  @override
  String get score_title => 'मेरा स्कोर';

  @override
  String get score_this_month => 'इस महीने';

  @override
  String get score_out_of => '100 में से';

  @override
  String get score_rank_label => 'आपकी रैंक';

  @override
  String score_rank_value(int rank) {
    return 'रैंक $rank';
  }

  @override
  String get score_not_ranked => 'अभी रैंक नहीं';

  @override
  String get score_not_ranked_hint =>
      'इस महीने ज़रूरी ट्रिप पूरी होने पर आपकी रैंक दिखेगी।';

  @override
  String get score_speed_title => 'कोटेशन की गति';

  @override
  String score_speed_value(String time) {
    return 'आप आमतौर पर $time में जवाब देते हैं';
  }

  @override
  String get score_speed_none => 'इस महीने अभी कोई कोटेशन नहीं भेजा';

  @override
  String score_time_sec(int n) {
    return '$n सेकंड';
  }

  @override
  String score_time_min(int n) {
    return '$n मिनट';
  }

  @override
  String score_time_hr(int h, int m) {
    return '$h घंटे $m मिनट';
  }

  @override
  String get score_quoted_label => 'आपने इन रिक्वायरमेंट पर कोटेशन भेजा';

  @override
  String get score_reliability_label => 'वादे के अनुसार पूरी हुई ट्रिप';

  @override
  String get score_trips_label => 'इस महीने की ट्रिप';

  @override
  String score_percent(String pct) {
    return '$pct%';
  }

  @override
  String get score_not_available => 'अभी उपलब्ध नहीं';

  @override
  String score_updated(String time) {
    return 'अपडेट: $time';
  }

  @override
  String get score_tip =>
      'जल्दी कोटेशन भेजें और समय पर गाड़ी पहुँचाएँ, रैंकिंग ऊपर जाएगी।';

  @override
  String get score_see_leaderboard => 'टॉप 10 ब्रोकर';

  @override
  String get leaderboard_title => 'रैंकिंग';

  @override
  String leaderboard_month(String month) {
    return 'महीना: $month';
  }

  @override
  String get leaderboard_you => 'आप';

  @override
  String leaderboard_own_ranked(int rank) {
    return 'इस महीने आपकी रैंक: $rank';
  }

  @override
  String leaderboard_own_not_ranked(int trips, int min) {
    return 'अभी रैंक नहीं। आपकी $trips ट्रिप हुईं; $min चाहिए।';
  }

  @override
  String leaderboard_trips(int n) {
    return '$n ट्रिप';
  }

  @override
  String leaderboard_points(String score) {
    return '$score अंक';
  }

  @override
  String get leaderboard_empty_title => 'अभी कोई रैंकिंग नहीं';

  @override
  String get leaderboard_empty_body => 'महीना पूरा होने पर रैंकिंग दिखेगी।';

  @override
  String leaderboard_not_ranked_count(int n) {
    return '$n और ब्रोकर की रैंक नहीं (ट्रिप कम हैं)।';
  }

  @override
  String get ann_title => 'घोषणाएँ';

  @override
  String ann_new_count(int n) {
    return '$n नई';
  }

  @override
  String get ann_new => 'नई';

  @override
  String get ann_read => 'पढ़ ली';

  @override
  String get ann_must_read => 'ज़रूर पढ़ें';

  @override
  String get ann_has_attachment => 'अटैचमेंट है';

  @override
  String get ann_attachment_note =>
      'इस संदेश के साथ अटैचमेंट है। देखने के लिए ATOL से पूछें या वेब पोर्टल खोलें।';

  @override
  String get ann_empty_title => 'कोई घोषणा नहीं';

  @override
  String get ann_empty_body => 'ATOL के संदेश यहाँ दिखेंगे।';

  @override
  String get ann_detail_title => 'घोषणा';

  @override
  String get ann_open => 'खोलें';

  @override
  String get ann_mark_read_saved =>
      'पढ़ी हुई मार्क की। इंटरनेट आने पर भेजी जाएगी।';

  @override
  String get ann_not_saved_offline =>
      'अभी नहीं खुली। यह संदेश पढ़ने के लिए इंटरनेट जोड़ें।';

  @override
  String get outbox_kind_announcement_read => 'घोषणा पढ़ी';

  @override
  String get help_title => 'मदद';

  @override
  String get help_show_tour => 'टूर फिर से देखें';

  @override
  String get help_call_helpdesk => 'हेल्पडेस्क को कॉल करें';

  @override
  String get help_no_helpdesk => 'हेल्पडेस्क का नंबर उपलब्ध नहीं है।';

  @override
  String get help_call_failed => 'डायलर नहीं खुल सका।';

  @override
  String get help_videos_title => 'मदद वीडियो';

  @override
  String get help_videos_empty_title => 'अभी कोई वीडियो नहीं';

  @override
  String get help_videos_empty_body => 'छोटे मदद वीडियो यहाँ दिखेंगे।';

  @override
  String get help_video_watch => 'देखें';

  @override
  String get help_video_needs_internet => 'इस वीडियो के लिए इंटरनेट चाहिए।';

  @override
  String get help_video_unavailable => 'यह वीडियो अभी ऐप में नहीं चल सकता।';

  @override
  String get help_tour_unavailable => 'अभी कोई टूर नहीं है।';

  @override
  String get tour_title => 'छोटा टूर';

  @override
  String tour_step_of(int n, int total) {
    return 'चरण $n / $total';
  }

  @override
  String get tour_next => 'आगे';

  @override
  String get tour_skip => 'छोड़ें';

  @override
  String get tour_done => 'पूरा हुआ';

  @override
  String get map_title => 'नक्शा';

  @override
  String get map_not_configured_title => 'नक्शा अभी चालू नहीं है';

  @override
  String get map_not_configured_body =>
      'अभी सूची दिख रही है। पिकअप के पास अपनी गाड़ियाँ और वेंडर देखने के लिए किसी काम को दबाएँ।';

  @override
  String get map_empty_title => 'नक्शे पर कुछ नहीं';

  @override
  String get map_empty_body =>
      'रूट की जानकारी वाली खुली इन्क्वायरी और प्लेसमेंट यहाँ दिखेंगी।';

  @override
  String map_not_on_map(int n) {
    return '$n की लोकेशन नहीं है';
  }

  @override
  String get map_kind_enquiry => 'इन्क्वायरी';

  @override
  String get map_kind_placement => 'प्लेसमेंट';

  @override
  String get nearby_title => 'पिकअप के पास';

  @override
  String nearby_pickup(String place) {
    return 'पिकअप: $place';
  }

  @override
  String nearby_own_title(String place) {
    return '$place में अपनी गाड़ियाँ';
  }

  @override
  String nearby_own_empty(String place) {
    return '$place में कोई खाली अपनी गाड़ी नहीं है।';
  }

  @override
  String get nearby_vendors_title => 'सबसे पास के वेंडर';

  @override
  String get nearby_vendors_empty => 'किसी वेंडर की बेस लोकेशन पता नहीं है।';

  @override
  String nearby_km(String km) {
    return '$km किमी दूर';
  }

  @override
  String get nearby_open_maps => 'मैप्स ऐप में खोलें';

  @override
  String get nearby_maps_failed => 'मैप्स ऐप नहीं खुल सका।';

  @override
  String get nearby_vendor_type_owner => 'मालिक';

  @override
  String get nearby_vendor_type_broker => 'ब्रोकर';

  @override
  String get nearby_vendor_type_both => 'ब्रोकर और मालिक';

  @override
  String map_route(String from, String to) {
    return '$from से $to';
  }

  @override
  String get apr_title => 'मंज़ूरी';

  @override
  String get apr_empty_title => 'आपके पास कुछ बाकी नहीं है';

  @override
  String get apr_empty_body => 'नई मंज़ूरियाँ यहाँ दिखेंगी।';

  @override
  String apr_capped(int count) {
    return 'हर तरह के सबसे नए $count दिख रहे हैं। बाकी देखने के लिए कुछ पर फैसला करें।';
  }

  @override
  String apr_count(int count) {
    return '$count पर आपके फैसले का इंतज़ार है';
  }

  @override
  String apr_waiting_badge(int count) {
    return '$count बाकी';
  }

  @override
  String get apr_type_vendor => 'नया वेंडर';

  @override
  String get apr_type_blacklist => 'ब्लैकलिस्ट';

  @override
  String get apr_type_suspension => 'सस्पेंशन';

  @override
  String get apr_type_lift => 'ब्लैकलिस्ट हटाना';

  @override
  String apr_requested_by(String name) {
    return '$name ने माँगा';
  }

  @override
  String get apr_age_today => 'आज';

  @override
  String apr_age_days(int days) {
    String _temp0 = intl.Intl.pluralLogic(
      days,
      locale: localeName,
      other: '$days दिन पहले',
      one: '1 दिन पहले',
    );
    return '$_temp0';
  }

  @override
  String get apr_detail_title => 'फैसला करें';

  @override
  String get apr_requested_by_label => 'किसने माँगा';

  @override
  String get apr_requested_on => 'कब माँगा';

  @override
  String get apr_note_label => 'नोट';

  @override
  String get apr_approve => 'मंज़ूरी दें';

  @override
  String get apr_reject => 'मना करें';

  @override
  String get apr_confirm_title => 'क्या मंज़ूरी देनी है?';

  @override
  String apr_confirm_body(String type, String name) {
    return '$type: $name';
  }

  @override
  String get apr_confirm_yes => 'हाँ, मंज़ूरी दें';

  @override
  String get apr_reject_title => 'मना करने का कारण क्या है?';

  @override
  String get apr_reason_label => 'कारण';

  @override
  String get apr_reason_required => 'कारण लिखें (कम से कम 5 अक्षर)';

  @override
  String get apr_approved => 'मंज़ूर हो गया';

  @override
  String get apr_rejected => 'मना कर दिया गया';

  @override
  String get apr_needs_connection =>
      'इंटरनेट नहीं है। कुछ भेजा नहीं गया। इंटरनेट आने पर फिर कोशिश करें।';

  @override
  String get usr_title => 'यूज़र';

  @override
  String get usr_search_label => 'नाम, मोबाइल या ईमेल खोजें';

  @override
  String get usr_empty_title => 'कोई यूज़र नहीं मिला';

  @override
  String get usr_empty_body => 'कोई दूसरा नाम या नंबर आज़माएँ।';

  @override
  String get usr_partner => 'पार्टनर';

  @override
  String get usr_staff => 'स्टाफ';

  @override
  String get usr_status_active => 'चालू';

  @override
  String get usr_status_inactive => 'बंद';

  @override
  String get usr_detail_title => 'यूज़र';

  @override
  String get usr_kind_label => 'भूमिका';

  @override
  String get usr_mobile_label => 'मोबाइल नंबर';

  @override
  String get usr_email_label => 'ईमेल';

  @override
  String get usr_deactivate => 'बंद करें';

  @override
  String get usr_deactivate_title => 'इस यूज़र को बंद करें?';

  @override
  String get usr_reason_label => 'कारण';

  @override
  String get usr_reason_required => 'कारण लिखें (कम से कम 5 अक्षर)';

  @override
  String get usr_deactivated => 'यूज़र बंद हो गया और हर फोन से लॉगआउट हो गया';

  @override
  String get usr_activate => 'चालू करें';

  @override
  String get usr_activate_title => 'इस यूज़र को चालू करें?';

  @override
  String usr_activate_body(String name) {
    return '$name फिर से लॉगिन कर सकेंगे।';
  }

  @override
  String get usr_activated => 'यूज़र चालू हो गया';

  @override
  String get usr_reset_access => 'एक्सेस रीसेट करें';

  @override
  String get usr_reset_access_title => 'एक्सेस रीसेट करें?';

  @override
  String usr_reset_access_body(String name) {
    return '$name हर फोन से लॉगआउट हो जाएँगे और दोबारा लॉगिन करना होगा।';
  }

  @override
  String get usr_access_reset_done => 'हर फोन से लॉगआउट हो गया';

  @override
  String get usr_reset_device => 'डिवाइस रीसेट करें';

  @override
  String get usr_reset_device_title => 'इस पार्टनर का डिवाइस रीसेट करें?';

  @override
  String usr_reset_device_body(String name) {
    return '$name लॉगआउट हो जाएँगे। अगला OTP लॉगिन नया फोन दर्ज करेगा।';
  }

  @override
  String get usr_device_reset_done =>
      'डिवाइस रीसेट हो गया। अगला OTP लॉगिन नया फोन दर्ज करेगा।';

  @override
  String get usr_devices_title => 'लॉगिन वाले फोन';

  @override
  String get usr_no_devices => 'कोई फोन लॉगिन नहीं है।';

  @override
  String usr_last_seen(String when) {
    return 'आखिरी बार: $when';
  }

  @override
  String get usr_logout_device => 'इस फोन को लॉगआउट करें';

  @override
  String get usr_logout_device_title => 'इस फोन को लॉगआउट करें?';

  @override
  String usr_logout_device_body(String device) {
    return '$device अभी लॉगआउट हो जाएगा।';
  }

  @override
  String get usr_device_logged_out => 'फोन लॉगआउट हो गया';

  @override
  String get usr_last_approver =>
      'यह आखिरी चालू MD या डायरेक्टर है। एक्सेस के बदलाव इन्हीं की मंज़ूरी से होते हैं, इसलिए एक को चालू रखें।';

  @override
  String get usr_last_admin =>
      'यह आखिरी चालू एडमिन है। पहले दूसरा एडमिन बनाएँ।';

  @override
  String get usr_needs_connection => 'इंटरनेट नहीं है। कुछ बदला नहीं गया।';

  @override
  String get bio_setting_title => 'फिंगरप्रिंट या चेहरे से खोलें';

  @override
  String get bio_setting_body => 'पासवर्ड डाले बिना ऐप खोलें।';

  @override
  String get bio_enable_failed =>
      'चालू नहीं हो सका। देखें कि इस फोन में फिंगरप्रिंट या चेहरा सेट है।';

  @override
  String get bio_prompt_reason => 'ATOL मैनेजमेंट ऐप खोलें';

  @override
  String get bio_lock_title => 'ऐप लॉक है';

  @override
  String get bio_lock_body => 'ऐप खोलने के लिए फिंगरप्रिंट या चेहरा लगाएँ।';

  @override
  String get bio_unlock => 'खोलें';

  @override
  String get bio_use_password => 'पासवर्ड से खोलें';

  @override
  String bio_tries_left(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'पहचान नहीं हुई। $count कोशिशें बाकी हैं।',
      one: 'पहचान नहीं हुई। 1 कोशिश बाकी है।',
    );
    return '$_temp0';
  }

  @override
  String get bio_failed_notice =>
      'फिंगरप्रिंट या चेहरा 3 बार नहीं पहचाना गया। पासवर्ड से लॉगिन करें।';

  @override
  String get bio_changed_notice =>
      'इस फोन के फिंगरप्रिंट या चेहरे बदल गए हैं। एक बार पासवर्ड से लॉगिन करें।';

  @override
  String get fp_link => 'पासवर्ड भूल गए?';

  @override
  String get fp_title => 'पासवर्ड भूल गए';

  @override
  String get fp_subtitle =>
      'अपना ईमेल या मोबाइल नंबर डालें। आपके दर्ज मोबाइल नंबर पर OTP भेजा जाएगा।';

  @override
  String get fp_send_otp => 'OTP भेजें';

  @override
  String get fp_reset_title => 'नया पासवर्ड';

  @override
  String get fp_otp_sent =>
      'अगर खाता मौजूद है तो दर्ज मोबाइल नंबर पर 6 अंकों का OTP भेजा गया है।';

  @override
  String get fp_new_password => 'नया पासवर्ड';

  @override
  String get fp_confirm_password => 'नया पासवर्ड फिर से डालें';

  @override
  String get fp_password_rule =>
      'कम से कम 10 अक्षर, जिनमें एक बड़ा अक्षर, एक छोटा अक्षर और एक अंक हो';

  @override
  String get fp_password_short => 'कम से कम 10 अक्षर रखें';

  @override
  String get fp_password_long => 'ज़्यादा से ज़्यादा 128 अक्षर रखें';

  @override
  String get fp_password_kinds =>
      'एक बड़ा अक्षर, एक छोटा अक्षर और एक अंक जोड़ें';

  @override
  String get fp_password_mismatch => 'दोनों पासवर्ड एक जैसे नहीं हैं';

  @override
  String get fp_save => 'पासवर्ड सेव करें';

  @override
  String get fp_done => 'पासवर्ड बदल गया। नए पासवर्ड से लॉगिन करें।';

  @override
  String get err_password_change_required =>
      'आगे बढ़ने के लिए नया पासवर्ड बनाएँ।';

  @override
  String get cp_title => 'नया पासवर्ड बनाएँ';

  @override
  String get cp_body =>
      'एडमिन ने आपका पासवर्ड रीसेट किया है। आगे बढ़ने के लिए नया पासवर्ड बनाएँ।';

  @override
  String get cp_current => 'अस्थायी पासवर्ड';

  @override
  String get cp_current_required => 'अस्थायी पासवर्ड डालें';

  @override
  String get cp_save => 'पासवर्ड सेव करें';

  @override
  String get cp_done => 'पासवर्ड बदल गया।';

  @override
  String get cp_sign_out => 'लॉगआउट करें';

  @override
  String get task_reassign => 'किसी और को दें';

  @override
  String get task_reassign_title => 'यह काम किसे देना है';

  @override
  String get task_reassign_search => 'नाम खोजें';

  @override
  String get task_reassign_none => 'कोई व्यक्ति नहीं मिला';

  @override
  String get task_reassign_reason => 'कारण';

  @override
  String get task_reassign_reason_required => 'कारण लिखें (कम से कम 5 अक्षर)';

  @override
  String get task_reassign_pick_required => 'किसी व्यक्ति को चुनें';

  @override
  String get task_reassign_confirm => 'काम दें';

  @override
  String task_reassigned(String name) {
    return 'काम $name को दे दिया गया';
  }

  @override
  String get task_reassign_needs_connection =>
      'इंटरनेट नहीं है। कुछ भेजा नहीं गया।';

  @override
  String get task_call_owner => 'ज़िम्मेदार व्यक्ति को कॉल करें';

  @override
  String get task_call_failed => 'फोन डायलर नहीं खुल सका';

  @override
  String get apr_type_extension => 'समय बढ़ाना';

  @override
  String get apr_type_costlier => 'महँगा कोटेशन';

  @override
  String get apr_new_deadline_label => 'नया आख़िरी समय';

  @override
  String get apr_variance_label => 'सबसे सस्ते कोटेशन से ज़्यादा';

  @override
  String apr_variance_value(String pct) {
    return '$pct% ज़्यादा';
  }

  @override
  String get err_approval_pending =>
      'इसके लिए मंज़ूरी का अनुरोध पहले से फ़ैसले का इंतज़ार कर रहा है।';

  @override
  String get notif_approval_approved_title => 'अनुरोध मंज़ूर हुआ';

  @override
  String get notif_approval_rejected_title => 'अनुरोध मना किया गया';

  @override
  String notif_approval_requested_extension(String label) {
    return '$label का समय बढ़ाने का अनुरोध आपके फ़ैसले का इंतज़ार कर रहा है।';
  }

  @override
  String notif_approval_requested_costlier(String label) {
    return '$label का महँगा कोटेशन चुनने का अनुरोध आपके फ़ैसले का इंतज़ार कर रहा है।';
  }

  @override
  String notif_approval_decided_extension(String label) {
    return '$label का समय बढ़ाने का अनुरोध।';
  }

  @override
  String notif_approval_decided_costlier(String label) {
    return '$label का महँगा कोटेशन चुनने का अनुरोध।';
  }

  @override
  String get notif_vendor_approved_title => 'नया वेंडर मंज़ूर हुआ';

  @override
  String get notif_vendor_rejected_title => 'नया वेंडर मना किया गया';

  @override
  String notif_vendor_decided_body(String firm, String note) {
    return '$firm। $note';
  }

  @override
  String get notif_task_reassign_title => 'काम किसी और को देने हैं';

  @override
  String notif_task_reassign_body(String name, int count) {
    return '$name के $count खुले काम किसी और को देने हैं।';
  }

  @override
  String get notif_enquiry_duplicate_title =>
      'आपकी इन्क्वायरी जैसी दोबारा इन्क्वायरी';

  @override
  String notif_enquiry_duplicate_body(
    String who,
    String number,
    String existing,
  ) {
    return '$who ने $number डाली, जबकि यह आपकी इन्क्वायरी $existing जैसी लगती है।';
  }

  @override
  String get notif_type_task_reassign_flagged => 'काम किसी और को देने हैं';

  @override
  String get notif_type_enquiry_duplicate_override =>
      'दोबारा इन्क्वायरी डाली गई';

  @override
  String get usr_reset_password => 'पासवर्ड रीसेट करें';

  @override
  String get usr_reset_confirm_title => 'पासवर्ड रीसेट करें?';

  @override
  String usr_reset_confirm_body(String name) {
    return '$name हर जगह से लॉगआउट हो जाएँगे और अगली बार लॉगिन पर नया पासवर्ड बनाना होगा।';
  }

  @override
  String get usr_reset_done_title => 'अस्थायी पासवर्ड';

  @override
  String usr_reset_done_body(String name) {
    return 'यह पासवर्ड अभी $name को दें। यह सिर्फ़ एक बार दिखता है।';
  }

  @override
  String get usr_reset_copy => 'पासवर्ड कॉपी करें';

  @override
  String get usr_reset_copied => 'पासवर्ड कॉपी हो गया।';

  @override
  String get usr_reset_done => 'हो गया';

  @override
  String get enq_copy_offline_note =>
      'नेटवर्क नहीं है: इस फ़ोन से कॉपी किया। भेजते समय रेट और बाकी नियम जाँचे जाएँगे।';

  @override
  String get avail_add => 'गाड़ी जोड़ें';

  @override
  String get addv_title => 'गाड़ी जोड़ें';

  @override
  String get addv_type_label => 'गाड़ी का प्रकार';

  @override
  String get addv_type_required => 'गाड़ी का प्रकार चुनें';

  @override
  String get addv_checked_note =>
      'नई गाड़ी का नंबर ATOL जाँचता है। उसके बाद आप गाड़ी का इस्तेमाल कर सकते हैं।';

  @override
  String get addv_save => 'गाड़ी सेव करें';

  @override
  String get addv_saved => 'गाड़ी जुड़ गई। ATOL नंबर की जाँच करेगा।';

  @override
  String get outbox_kind_vehicle_add => 'नई गाड़ी';

  @override
  String get apr_type_change => 'बदलाव का अनुरोध';

  @override
  String get apr_kind_role_permissions => 'भूमिका की अनुमतियाँ';

  @override
  String get apr_kind_role_field_groups => 'भूमिका की डेटा पहुँच';

  @override
  String get apr_kind_setting => 'सेटिंग';

  @override
  String get apr_kind_ai => 'AI सेटिंग';

  @override
  String get apr_kind_targets => 'फ़नल के लक्ष्य';

  @override
  String get apr_change_what => 'क्या बदल रहा है';

  @override
  String get apr_change_reason => 'बताया गया कारण';

  @override
  String get apr_change_diff_title => 'क्या बदलेगा';

  @override
  String get apr_diff_now => 'अभी';

  @override
  String get apr_diff_new => 'बदलकर होगा';

  @override
  String get apr_diff_added => 'जोड़ा जाएगा';

  @override
  String get apr_diff_removed => 'हटाया जाएगा';

  @override
  String get apr_value_empty => 'खाली';

  @override
  String get apr_value_yes => 'हाँ';

  @override
  String get apr_value_no => 'नहीं';

  @override
  String get apr_stale_no_change =>
      'यह बदलाव पहले से लागू है। मंज़ूर करने को कुछ नहीं बचा। बंद करने के लिए इसे अस्वीकार करें।';

  @override
  String get apr_stale_other =>
      'यह बदलाव अब लागू नहीं हो सकता। आप इसे सिर्फ़ अस्वीकार कर सकते हैं।';

  @override
  String get hist_button => 'बदलाव का इतिहास देखें';

  @override
  String get hist_title => 'बदलाव का इतिहास';

  @override
  String get hist_empty_title => 'कोई बदलाव दर्ज नहीं';

  @override
  String get hist_empty_body => 'इस रिकॉर्ड के बदलाव यहाँ दिखेंगे।';

  @override
  String get hist_more => 'पुराने बदलाव दिखाएँ';

  @override
  String get hist_action_create => 'बनाया गया';

  @override
  String get hist_action_update => 'बदला गया';

  @override
  String get hist_action_delete => 'हटाया गया';

  @override
  String get hist_action_other => 'अपडेट हुआ';

  @override
  String hist_by(String name) {
    return '$name द्वारा';
  }

  @override
  String hist_from_to(String before, String after) {
    return '$before से $after';
  }

  @override
  String hist_set_to(String after) {
    return '$after किया गया';
  }

  @override
  String get hist_action_approve => 'मंज़ूर किया गया';

  @override
  String get hist_action_reject => 'अस्वीकार किया गया';

  @override
  String get avail_pending_note =>
      'पहले ATOL इस गाड़ी की पुष्टि करेगा। उसके बाद आप बता सकेंगे कि यह कब खाली है।';

  @override
  String get err_vehicle_not_verified =>
      'इस गाड़ी की ATOL से पुष्टि होना बाकी है';

  @override
  String get err_onboarding_branch_required =>
      'वह ब्रांच चुनें जो इस वेंडर को जोड़ रही है';

  @override
  String get err_no_change => 'इस अनुरोध से कुछ नहीं बदलता';

  @override
  String get err_unsupported_entity =>
      'इस तरह के रिकॉर्ड का इतिहास उपलब्ध नहीं है';

  @override
  String get apr_kind_org_structure => 'संगठन की संरचना';

  @override
  String get apr_kind_org_levels => 'स्तर और पदनाम';

  @override
  String get apr_kind_employees => 'कर्मचारी';

  @override
  String get apr_change_operation => 'क्या किया जाएगा';

  @override
  String get apr_change_new_only => 'यह रखा जाएगा';

  @override
  String get apr_op_zone_create => 'ज़ोन जोड़ें';

  @override
  String get apr_op_zone_update => 'ज़ोन बदलें';

  @override
  String get apr_op_region_create => 'रीजन जोड़ें';

  @override
  String get apr_op_region_update => 'रीजन बदलें';

  @override
  String get apr_op_branch_create => 'ब्रांच जोड़ें';

  @override
  String get apr_op_branch_update => 'ब्रांच बदलें';

  @override
  String get apr_op_branch_working_hours => 'ब्रांच के काम के घंटे बदलें';

  @override
  String get apr_op_branch_coverage => 'ब्रांच का कवरेज बदलें';

  @override
  String get apr_op_holiday_create => 'छुट्टी जोड़ें';

  @override
  String get apr_op_holiday_remove => 'छुट्टी हटाएँ';

  @override
  String get apr_op_level_rename => 'स्तर का नाम बदलें';

  @override
  String get apr_op_vertical_levels => 'वर्टिकल के स्तर बदलें';

  @override
  String get apr_op_designation_create => 'पदनाम जोड़ें';

  @override
  String get apr_op_designation_update => 'पदनाम बदलें';

  @override
  String get apr_op_employee_create => 'कर्मचारी जोड़ें';

  @override
  String get apr_op_employee_update => 'कर्मचारी की जानकारी बदलें';

  @override
  String get apr_op_employee_deactivate => 'कर्मचारी को निष्क्रिय करें';

  @override
  String get apr_op_employee_branches => 'कर्मचारी की ब्रांच बदलें';

  @override
  String get apr_kind_role_admin => 'भूमिकाएँ और यूज़र की भूमिकाएँ';

  @override
  String get apr_kind_ladder => 'एस्केलेशन सीढ़ी';

  @override
  String get apr_kind_trend => 'रुझान अलर्ट';

  @override
  String get apr_kind_setting_reset => 'सेटिंग रीसेट';

  @override
  String get apr_op_role_create => 'भूमिका जोड़ें';

  @override
  String get apr_op_role_update => 'भूमिका बदलें';

  @override
  String get apr_op_role_deactivate => 'भूमिका को निष्क्रिय करें';

  @override
  String get apr_op_user_roles => 'यूज़र की भूमिकाएँ बदलें';

  @override
  String get apr_op_ladder_save => 'एस्केलेशन सीढ़ी सेव करें';

  @override
  String get apr_op_trend_config => 'रुझान अलर्ट की सेटिंग बदलें';

  @override
  String get apr_op_setting_reset => 'सेटिंग का बदलाव हटाएँ';

  @override
  String get profile_privacy => 'प्राइवेसी पॉलिसी';

  @override
  String get profile_privacy_hint =>
      'पढ़ें कि हम आपकी जानकारी कैसे इस्तेमाल करते हैं';

  @override
  String get profile_privacy_open_failed =>
      'पेज नहीं खुला। थोड़ी देर बाद फिर से कोशिश करें।';

  @override
  String get profile_delete_account => 'मेरा अकाउंट हटाएँ';

  @override
  String get profile_delete_account_hint => 'अपनी जानकारी हटाने का अनुरोध करें';

  @override
  String get account_delete_title => 'मेरा अकाउंट हटाएँ';

  @override
  String get account_delete_intro => 'अकाउंट हटाने पर:';

  @override
  String get account_delete_point_personal =>
      'आपकी निजी जानकारी 30 दिन के अंदर हटा दी जाएगी।';

  @override
  String get account_delete_point_business =>
      'कंपनी के हिसाब के लिए कोटेशन, ट्रिप और पेमेंट जैसे बिज़नेस रिकॉर्ड रखे जाते हैं।';

  @override
  String get account_delete_point_logout =>
      'आप लॉगआउट हो जाएँगे और दोबारा लॉगिन नहीं कर पाएँगे।';

  @override
  String get account_delete_reason_label => 'कारण (ज़रूरी नहीं)';

  @override
  String get account_delete_reason_hint => 'बताइए, आप क्यों जा रहे हैं';

  @override
  String get account_delete_button => 'मेरा अकाउंट हटाएँ';

  @override
  String get account_delete_confirm_title => 'अकाउंट हटाना है?';

  @override
  String get account_delete_confirm_body =>
      'आपकी निजी जानकारी 30 दिन के अंदर हटा दी जाएगी। तब तक आप अनुरोध रद्द कर सकते हैं।';

  @override
  String get account_delete_confirm_yes => 'हाँ, हटाएँ';

  @override
  String get account_delete_requested =>
      'अनुरोध भेज दिया गया। हम 30 दिन के अंदर आपकी जानकारी हटा देंगे।';

  @override
  String get account_delete_status_title => 'हटाने का अनुरोध किया गया है';

  @override
  String get account_delete_status_body =>
      'अनुरोध के 30 दिन के अंदर आपकी निजी जानकारी हटा दी जाएगी। बिज़नेस रिकॉर्ड रखे जाते हैं।';

  @override
  String account_delete_status_since(String date) {
    return 'अनुरोध की तारीख: $date';
  }

  @override
  String get account_delete_cancel_button => 'अनुरोध रद्द करें';

  @override
  String get account_delete_cancelled =>
      'अनुरोध रद्द हो गया। आपका अकाउंट चालू रहेगा।';

  @override
  String get account_delete_offline_title => 'इंटरनेट नहीं है';

  @override
  String get account_delete_offline_body =>
      'इसके लिए इंटरनेट चाहिए। इसे बाद के लिए सेव नहीं किया जा सकता। इंटरनेट जोड़कर फिर कोशिश करें।';
}
