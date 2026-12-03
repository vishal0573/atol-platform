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
  String get err_missing_vehicle_details => 'गाड़ी की जानकारी बाकी है।';

  @override
  String get err_invalid_state_transition => 'अभी यह नहीं हो सकता।';

  @override
  String get err_idempotency_key_reused => 'कृपया फिर से कोशिश करें।';

  @override
  String get err_wa_window_closed => 'WhatsApp जवाब देने का समय खत्म हो गया।';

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
}
