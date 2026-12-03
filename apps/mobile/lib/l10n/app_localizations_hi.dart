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
  String get common_logout => 'लॉग आउट';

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
  String get auth_partner_title => 'अपने मोबाइल नंबर से साइन इन करें';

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
  String get auth_staff_title => 'साइन इन करें';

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
  String get auth_sign_in => 'साइन इन';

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
  String get err_unauthenticated => 'कृपया फिर से साइन इन करें।';

  @override
  String get err_invalid_credentials => 'ID या पासवर्ड ग़लत है।';

  @override
  String get err_token_expired =>
      'आपका सेशन खत्म हो गया। कृपया फिर से साइन इन करें।';

  @override
  String get err_refresh_reused => 'कृपया फिर से साइन इन करें।';

  @override
  String get err_device_revoked =>
      'इस फ़ोन को साइन आउट कर दिया गया है। कृपया फिर से साइन इन करें।';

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
  String get profile_devices_hint => 'देखें कि आप कहाँ-कहाँ साइन इन हैं';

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
  String get devices_logout => 'इस फ़ोन को लॉग आउट करें';

  @override
  String devices_logout_title(String name) {
    return '$name को लॉग आउट करें?';
  }

  @override
  String get devices_logout_body =>
      'वह फ़ोन अगली बार नेट से जुड़ते ही साइन आउट हो जाएगा।';

  @override
  String get devices_logout_done => 'फ़ोन लॉग आउट हो गया';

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
  String get team_enquiries_title => 'पूछताछ';

  @override
  String get team_kind_enquiry => 'पूछताछ';

  @override
  String get team_kind_placement => 'प्लेसमेंट';

  @override
  String get team_empty_title => 'अभी कोई रिक्वायरमेंट नहीं';

  @override
  String get team_empty_body =>
      'आपकी शाखा की पूछताछ और प्लेसमेंट यहाँ दिखेंगी।';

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
  String get fleet_empty_body => 'आपकी शाखा की गाड़ियाँ यहाँ दिखेंगी।';

  @override
  String get enq_new_button => 'नई पूछताछ';

  @override
  String get enq_new_title => 'पूछताछ भेजें';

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
  String get enq_post_button => 'पूछताछ भेजें';

  @override
  String get enq_post_now => 'अभी भेजें';

  @override
  String get enq_saved_not_posted =>
      'पूछताछ सेव है पर अभी भेजी नहीं गई। अभी भेजें दबाएँ।';

  @override
  String get enq_duplicate_title => 'मिलती-जुलती पूछताछ है';

  @override
  String get enq_duplicate_body =>
      'ऐसी ही पूछताछ अभी भेजी जा चुकी है। इसे भी भेजें?';

  @override
  String enq_duplicate_body_numbers(String numbers) {
    return 'ऐसी ही पूछताछ अभी भेजी जा चुकी है: $numbers। इसे भी भेजें?';
  }

  @override
  String get enq_no_vendor_body =>
      'इस रूट पर कोई वेंडर नहीं मिला। यह सिर्फ़ ब्रांच को जाएगी।';

  @override
  String get enq_confirm_title => 'कृपया पक्का करें';

  @override
  String get enq_post_anyway => 'हाँ, भेजें';

  @override
  String get enq_posted_title => 'पूछताछ भेज दी गई';

  @override
  String get enq_done => 'हो गया';

  @override
  String get enq_post_another => 'एक और भेजें';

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
}
