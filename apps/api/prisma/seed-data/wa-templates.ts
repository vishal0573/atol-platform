// GENERATED from docs/design/05-notification-catalog.md section 3 (WA-01..WA-33). Do not edit by hand.
// Variables are the {{names}} of the English body in order of first appearance; Meta gets them as positional {{1}}...
export interface SeedTemplateButton {
  type: 'FLOW' | 'URL' | 'CALL' | 'QUICK_REPLY';
  text: string;
  variable?: string;
}
export interface SeedTemplate {
  wa: string;
  code: string;
  category: 'UTILITY' | 'AUTHENTICATION' | 'MARKETING';
  EN: { body: string; buttons: SeedTemplateButton[] };
  HI: { body: string; buttons: SeedTemplateButton[] };
}

export const WA_TEMPLATES: SeedTemplate[] = [
  {
    wa: 'WA-01',
    code: 'requirement_posted',
    category: 'UTILITY',
    EN: {
      body: 'ATOL - Vehicle requirement {{req_no}}\nRoute: {{route}}\nVehicle: {{vehicle}} x {{qty}}\nLoading: {{loading_time}}\nQuote by: {{deadline}}\nTap to send your rate, or call {{contact_name}}, ATOL {{branch}}.',
      buttons: [
        {
          type: 'FLOW',
          text: 'Quote now',
          variable: 'flow_token',
        },
        {
          type: 'URL',
          text: 'Open in app',
          variable: 'token',
        },
        {
          type: 'CALL',
          text: 'Call ATOL',
        },
      ],
    },
    HI: {
      body: 'ATOL - गाड़ी की रिक्वायरमेंट {{req_no}}\nरूट: {{route}}\nगाड़ी: {{vehicle}} x {{qty}}\nलोडिंग: {{loading_time}}\nकोटेशन भेजने का समय: {{deadline}}\nअपना रेट भेजने के लिए बटन दबाएँ, या ATOL {{branch}} में {{contact_name}} को कॉल करें।',
      buttons: [
        {
          type: 'FLOW',
          text: 'कोटेशन भेजें',
          variable: 'flow_token',
        },
        {
          type: 'URL',
          text: 'ऐप में खोलें',
          variable: 'token',
        },
        {
          type: 'CALL',
          text: 'ATOL को कॉल करें',
        },
      ],
    },
  },
  {
    wa: 'WA-02',
    code: 'requirement_updated',
    category: 'UTILITY',
    EN: {
      body: 'ATOL - Requirement {{req_no}} has changed\nRoute: {{route}}\nWhat changed: {{change_summary}}\nNew quote-by time: {{deadline}}\nPlease check and send your rate again if needed.',
      buttons: [
        {
          type: 'FLOW',
          text: 'Update your rate',
          variable: 'flow_token',
        },
      ],
    },
    HI: {
      body: 'ATOL - रिक्वायरमेंट {{req_no}} में बदलाव हुआ है\nरूट: {{route}}\nक्या बदला: {{change_summary}}\nकोटेशन भेजने का नया समय: {{deadline}}\nकृपया देखें, और ज़रूरत हो तो अपना रेट दोबारा भेजें।',
      buttons: [
        {
          type: 'FLOW',
          text: 'रेट अपडेट करें',
          variable: 'flow_token',
        },
      ],
    },
  },
  {
    wa: 'WA-03',
    code: 'deadline_reminder',
    category: 'UTILITY',
    EN: {
      body: 'Reminder: ATOL requirement {{req_no}} closes in {{minutes_left}} minutes.\nRoute: {{route}}, {{vehicle}} x {{qty}}.\nYou have not sent a rate yet. Tap below to quote, or reply "NA" if you have no vehicle.',
      buttons: [
        {
          type: 'FLOW',
          text: 'Quote now',
          variable: 'flow_token',
        },
      ],
    },
    HI: {
      body: 'याद दिलाना: ATOL रिक्वायरमेंट {{req_no}} {{minutes_left}} मिनट में बंद हो जाएगी।\nरूट: {{route}}, {{vehicle}} x {{qty}}।\nआपने अभी रेट नहीं भेजा है। रेट भेजने के लिए नीचे दबाएँ, या गाड़ी न हो तो "NA" लिखकर भेजें।',
      buttons: [
        {
          type: 'FLOW',
          text: 'Quote now',
          variable: 'flow_token',
        },
      ],
    },
  },
  {
    wa: 'WA-04',
    code: 'requirement_cancelled',
    category: 'UTILITY',
    EN: {
      body: 'ATOL - Requirement {{req_no}} is cancelled.\nRoute: {{route}}, {{vehicle}} x {{qty}}.\nReason: {{reason}}. Please do not send the vehicle. Sorry for the trouble.',
      buttons: [],
    },
    HI: {
      body: 'ATOL - रिक्वायरमेंट {{req_no}} रद्द हो गई है।\nरूट: {{route}}, {{vehicle}} x {{qty}}।\nकारण: {{reason}}। कृपया गाड़ी न भेजें। असुविधा के लिए खेद है।',
      buttons: [],
    },
  },
  {
    wa: 'WA-05',
    code: 'deadline_extended',
    category: 'UTILITY',
    EN: {
      body: 'ATOL - More time for requirement {{req_no}}.\nRoute: {{route}}, {{vehicle}} x {{qty}}.\nNew quote-by time: {{deadline}}.',
      buttons: [
        {
          type: 'FLOW',
          text: 'Quote now',
          variable: 'flow_token',
        },
      ],
    },
    HI: {
      body: 'ATOL - रिक्वायरमेंट {{req_no}} के लिए और समय मिला है।\nरूट: {{route}}, {{vehicle}} x {{qty}}।\nकोटेशन भेजने का नया समय: {{deadline}}।',
      buttons: [
        {
          type: 'FLOW',
          text: 'Quote now',
          variable: 'flow_token',
        },
      ],
    },
  },
  {
    wa: 'WA-06',
    code: 'quote_recorded_by_staff',
    category: 'UTILITY',
    EN: {
      body: 'ATOL has noted your rate for {{req_no}}.\nRoute: {{route}}, {{vehicle}}\nRate: {{rate}} per vehicle, quantity {{qty}}, available {{availability}}.\nNoted by {{staff_name}} after your call. Is this correct?',
      buttons: [
        {
          type: 'QUICK_REPLY',
          text: 'Correct',
        },
        {
          type: 'QUICK_REPLY',
          text: 'Wrong',
        },
      ],
    },
    HI: {
      body: 'ATOL ने {{req_no}} के लिए आपका रेट लिख लिया है।\nरूट: {{route}}, {{vehicle}}\nरेट: हर गाड़ी {{rate}}, संख्या {{qty}}, गाड़ी {{availability}} मिलेगी।\nआपके कॉल के बाद {{staff_name}} ने लिखा है। क्या यह सही है?',
      buttons: [
        {
          type: 'QUICK_REPLY',
          text: 'सही है',
        },
        {
          type: 'QUICK_REPLY',
          text: 'गलत है',
        },
      ],
    },
  },
  {
    wa: 'WA-07',
    code: 'quote_received_confirmation',
    category: 'UTILITY',
    EN: {
      body: 'Your quote for {{req_no}} is received.\nRate: {{rate}} per vehicle, quantity {{qty}}.\nYou can change it until {{deadline}}. We will tell you if you are selected.',
      buttons: [],
    },
    HI: {
      body: '{{req_no}} के लिए आपका कोटेशन मिल गया है।\nरेट: हर गाड़ी {{rate}}, संख्या {{qty}}।\nआप {{deadline}} तक बदल सकते हैं। चुने जाने पर हम आपको बताएँगे।',
      buttons: [],
    },
  },
  {
    wa: 'WA-08',
    code: 'broker_selected',
    category: 'UTILITY',
    EN: {
      body: 'Good news from ATOL. You are selected for {{req_no}}.\nRoute: {{route}}, {{vehicle}} x {{qty}}\nAgreed rate: {{rate}} per vehicle\nReporting: {{reporting_time}} at {{loading_point}}\nPlease send vehicle number and driver mobile by {{details_deadline}}.',
      buttons: [
        {
          type: 'FLOW',
          text: 'Add vehicle and driver',
          variable: 'flow_token',
        },
      ],
    },
    HI: {
      body: 'ATOL की तरफ़ से खुशखबरी। {{req_no}} के लिए आपको चुना गया है।\nरूट: {{route}}, {{vehicle}} x {{qty}}\nतय रेट: हर गाड़ी {{rate}}\nरिपोर्टिंग: {{reporting_time}}, {{loading_point}} पर\nकृपया {{details_deadline}} तक गाड़ी नंबर और ड्राइवर का मोबाइल भेजें।',
      buttons: [
        {
          type: 'FLOW',
          text: 'गाड़ी और ड्राइवर जोड़ें',
          variable: 'flow_token',
        },
      ],
    },
  },
  {
    wa: 'WA-09',
    code: 'vehicle_details_reminder',
    category: 'UTILITY',
    EN: {
      body: 'Reminder from ATOL: vehicle details are pending for {{req_no}}.\nRoute: {{route}}. Reporting time: {{reporting_time}}.\nPlease send the vehicle number and driver mobile now.',
      buttons: [
        {
          type: 'FLOW',
          text: 'Add vehicle and driver',
          variable: 'flow_token',
        },
      ],
    },
    HI: {
      body: 'ATOL की याद दिलाई: {{req_no}} के लिए गाड़ी की जानकारी बाकी है।\nरूट: {{route}}। रिपोर्टिंग का समय: {{reporting_time}}।\nकृपया अभी गाड़ी नंबर और ड्राइवर का मोबाइल भेजें।',
      buttons: [
        {
          type: 'FLOW',
          text: 'Add vehicle and driver',
          variable: 'flow_token',
        },
      ],
    },
  },
  {
    wa: 'WA-10',
    code: 'vehicle_confirmed_ack',
    category: 'UTILITY',
    EN: {
      body: 'ATOL has confirmed your vehicle {{vehicle_no}} for {{req_no}}.\nDriver: {{driver_name}}, {{driver_phone}}.\nPlease report at {{loading_point}} by {{reporting_time}}.',
      buttons: [],
    },
    HI: {
      body: 'ATOL ने {{req_no}} के लिए आपकी गाड़ी {{vehicle_no}} पक्की कर दी है।\nड्राइवर: {{driver_name}}, {{driver_phone}}।\nकृपया {{reporting_time}} तक {{loading_point}} पर पहुँचें।',
      buttons: [],
    },
  },
  {
    wa: 'WA-11',
    code: 'requirement_closed_not_selected',
    category: 'UTILITY',
    EN: {
      body: 'ATOL - Requirement {{req_no}} ({{route}}) is closed.\nThank you for your quote of {{rate}}. This time another vehicle was chosen. We will send you more requirements soon.',
      buttons: [],
    },
    HI: {
      body: 'ATOL - रिक्वायरमेंट {{req_no}} ({{route}}) बंद हो गई है।\n{{rate}} का कोटेशन भेजने के लिए धन्यवाद। इस बार दूसरी गाड़ी चुनी गई है। जल्द ही और रिक्वायरमेंट भेजेंगे।',
      buttons: [],
    },
  },
  {
    wa: 'WA-13',
    code: 'vendor_invite',
    category: 'UTILITY',
    EN: {
      body: 'Welcome to ATOL Partner, {{vendor_name}}.\nYou can now get vehicle requirements and send your rates on your phone.\nInstall the app and sign in with this mobile number. Your OTP will come on WhatsApp.',
      buttons: [
        {
          type: 'URL',
          text: 'Open ATOL Partner app',
          variable: 'token',
        },
      ],
    },
    HI: {
      body: 'ATOL Partner में आपका स्वागत है, {{vendor_name}}।\nअब आप अपने फ़ोन पर गाड़ी की रिक्वायरमेंट देख सकते हैं और रेट भेज सकते हैं।\nऐप इंस्टॉल करें और इसी मोबाइल नंबर से लॉगिन करें। OTP WhatsApp पर आएगा।',
      buttons: [
        {
          type: 'URL',
          text: 'Open ATOL Partner app',
          variable: 'token',
        },
      ],
    },
  },
  {
    wa: 'WA-14',
    code: 'vendor_activated',
    category: 'UTILITY',
    EN: {
      body: '{{vendor_name}}, your ATOL account is active.\nYou will now receive vehicle requirements for {{routes}}.\nNeed help? Call {{helpdesk_phone}}.',
      buttons: [],
    },
    HI: {
      body: '{{vendor_name}}, आपका ATOL अकाउंट चालू हो गया है।\nअब आपको {{routes}} की गाड़ी की रिक्वायरमेंट मिलेंगी।\nमदद चाहिए? {{helpdesk_phone}} पर कॉल करें।',
      buttons: [],
    },
  },
  {
    wa: 'WA-15',
    code: 'vendor_suspended',
    category: 'UTILITY',
    EN: {
      body: '{{vendor_name}}, your ATOL account is paused from {{from_date}} to {{to_date}}.\nYou will not get new requirements during this time. For details, please call {{helpdesk_phone}}.',
      buttons: [
        {
          type: 'CALL',
          text: 'Call ATOL',
        },
      ],
    },
    HI: {
      body: '{{vendor_name}}, आपका ATOL अकाउंट {{from_date}} से {{to_date}} तक रोका गया है।\nइस दौरान आपको नई रिक्वायरमेंट नहीं मिलेंगी। जानकारी के लिए {{helpdesk_phone}} पर कॉल करें।',
      buttons: [
        {
          type: 'CALL',
          text: 'Call ATOL',
        },
      ],
    },
  },
  {
    wa: 'WA-16',
    code: 'vendor_blacklisted',
    category: 'UTILITY',
    EN: {
      body: '{{vendor_name}}, ATOL has stopped your account. You will not get new requirements.\nTo know more or to ask for a review, please call {{helpdesk_phone}}.',
      buttons: [],
    },
    HI: {
      body: '{{vendor_name}}, ATOL ने आपका अकाउंट बंद कर दिया है। आपको नई रिक्वायरमेंट नहीं मिलेंगी।\nज़्यादा जानकारी या दोबारा जाँच के लिए {{helpdesk_phone}} पर कॉल करें।',
      buttons: [],
    },
  },
  {
    wa: 'WA-17',
    code: 'otp_login',
    category: 'AUTHENTICATION',
    EN: {
      body: '{{otp}} is your verification code. For your security, do not share this code.',
      buttons: [
        {
          type: 'URL',
          text: 'Copy code',
          variable: 'otp',
        },
      ],
    },
    HI: {
      body: '{{otp}} आपका वेरिफ़िकेशन कोड है। अपनी सुरक्षा के लिए यह कोड किसी को न बताएँ।',
      buttons: [
        {
          type: 'URL',
          text: 'कोड कॉपी करें',
          variable: 'otp',
        },
      ],
    },
  },
  {
    wa: 'WA-18',
    code: 'task_assigned',
    category: 'UTILITY',
    EN: {
      body: 'New task for you: {{req_no}}\nRoute: {{route}}, {{vehicle}} x {{qty}}\nPlease acknowledge in {{ack_minutes}} minutes. Deadline: {{deadline}}.',
      buttons: [
        {
          type: 'URL',
          text: 'Open task',
          variable: 'token',
        },
      ],
    },
    HI: {
      body: 'आपके लिए नया काम: {{req_no}}\nरूट: {{route}}, {{vehicle}} x {{qty}}\nकृपया {{ack_minutes}} मिनट में देख लिया दबाएँ। आख़िरी समय: {{deadline}}।',
      buttons: [
        {
          type: 'URL',
          text: 'Open task',
          variable: 'token',
        },
      ],
    },
  },
  {
    wa: 'WA-19',
    code: 'task_ack_overdue',
    category: 'UTILITY',
    EN: {
      body: 'Not acknowledged: {{req_no}} ({{route}}) has been waiting for {{minutes_waiting}} minutes with {{owner_name}}.\nIt will go to the next level at {{next_level_time}}.',
      buttons: [
        {
          type: 'URL',
          text: 'Open task',
          variable: 'token',
        },
        {
          type: 'CALL',
          text: 'Call owner',
        },
      ],
    },
    HI: {
      body: 'देख लिया नहीं दबाया गया: {{req_no}} ({{route}}) {{owner_name}} के पास {{minutes_waiting}} मिनट से रुकी है।\n{{next_level_time}} पर यह अगले स्तर पर जाएगी।',
      buttons: [
        {
          type: 'URL',
          text: 'Open task',
          variable: 'token',
        },
        {
          type: 'CALL',
          text: 'Call owner',
        },
      ],
    },
  },
  {
    wa: 'WA-20',
    code: 'escalation_alert',
    category: 'UTILITY',
    EN: {
      body: 'ESCALATION Level {{level}}: {{req_no}}, {{route}}\nProblem: {{problem}}\nBranch: {{branch}}. Owner: {{owner_name}}. Overdue by {{overdue_minutes}} minutes.\nPlease act or reassign.',
      buttons: [
        {
          type: 'URL',
          text: 'Open',
          variable: 'token',
        },
        {
          type: 'CALL',
          text: 'Call {{owner}}',
        },
      ],
    },
    HI: {
      body: 'एस्केलेशन स्तर {{level}}: {{req_no}}, {{route}}\nसमस्या: {{problem}}\nब्रांच: {{branch}}। ज़िम्मेदार: {{owner_name}}। {{overdue_minutes}} मिनट की देर।\nकृपया कार्रवाई करें या किसी और को दें।',
      buttons: [
        {
          type: 'URL',
          text: 'Open',
          variable: 'token',
        },
        {
          type: 'CALL',
          text: 'Call {{owner}}',
        },
      ],
    },
  },
  {
    wa: 'WA-21',
    code: 'placement_failed_alert',
    category: 'UTILITY',
    EN: {
      body: 'Placement failed: {{req_no}}, {{route}}, {{vehicle}} x {{pending_qty}} pending.\nReason: {{reason}}. Branch {{branch}}. Please see the app now.',
      buttons: [],
    },
    HI: {
      body: 'प्लेसमेंट असफल: {{req_no}}, {{route}}, {{vehicle}} x {{pending_qty}} बाकी।\nकारण: {{reason}}। ब्रांच {{branch}}। कृपया अभी ऐप देखें।',
      buttons: [],
    },
  },
  {
    wa: 'WA-22',
    code: 'rate_not_updated_alert',
    category: 'UTILITY',
    EN: {
      body: 'Rate not sent to client: {{req_no}} for {{client}}.\n{{quote_count}} quotes are in and the best is {{best_rate}}. Please send the rate to the client and mark it in the app.',
      buttons: [],
    },
    HI: {
      body: 'क्लाइंट को रेट नहीं भेजा गया: {{req_no}}, {{client}} के लिए।\n{{quote_count}} कोटेशन आ चुके हैं और सबसे अच्छा {{best_rate}} है। कृपया क्लाइंट को रेट भेजें और ऐप में दर्ज करें।',
      buttons: [],
    },
  },
  {
    wa: 'WA-23',
    code: 'vendor_backed_out_alert',
    category: 'UTILITY',
    EN: {
      body: '{{vendor_name}} has backed out of {{req_no}} ({{route}}). {{qty}} vehicle(s) are pending again.\nNext best quote: {{next_vendor}} at {{next_rate}}.',
      buttons: [],
    },
    HI: {
      body: '{{vendor_name}} ने {{req_no}} ({{route}}) में मना कर दिया है। {{qty}} गाड़ी फिर से बाकी हैं।\nअगला सबसे अच्छा कोटेशन: {{next_vendor}}, {{next_rate}}।',
      buttons: [],
    },
  },
  {
    wa: 'WA-24',
    code: 'inbox_reply_overdue',
    category: 'UTILITY',
    EN: {
      body: 'A WhatsApp message from {{sender_name}} has been waiting {{minutes_waiting}} minutes for your reply.\nPlease reply or assign it to someone.',
      buttons: [
        {
          type: 'URL',
          text: 'Open conversation',
          variable: 'token',
        },
      ],
    },
    HI: {
      body: '{{sender_name}} का WhatsApp संदेश {{minutes_waiting}} मिनट से आपके जवाब का इंतज़ार कर रहा है।\nकृपया जवाब दें या किसी और को दें।',
      buttons: [
        {
          type: 'URL',
          text: 'Open conversation',
          variable: 'token',
        },
      ],
    },
  },
  {
    wa: 'WA-25',
    code: 'daily_summary_digest',
    category: 'UTILITY',
    EN: {
      body: 'ATOL daily summary for {{date}}\nOpen requirements: {{open_count}}. Red items: {{red_count}}. Unanswered emails: {{email_count}}.\nTap to read your full briefing.',
      buttons: [
        {
          type: 'URL',
          text: 'Open briefing',
          variable: 'token',
        },
      ],
    },
    HI: {
      body: '{{date}} की ATOL रोज़ की रिपोर्ट\nखुली रिक्वायरमेंट: {{open_count}}। लाल निशान वाले मामले: {{red_count}}। बिना जवाब के ईमेल: {{email_count}}।\nपूरी ब्रीफिंग पढ़ने के लिए दबाएँ।',
      buttons: [
        {
          type: 'URL',
          text: 'Open briefing',
          variable: 'token',
        },
      ],
    },
  },
  {
    wa: 'WA-26',
    code: 'announcement',
    category: 'MARKETING',
    EN: {
      body: 'ATOL announcement\n{{announcement_text}}\n- {{sender_name}}, ATOL',
      buttons: [
        {
          type: 'URL',
          text: 'Read more',
          variable: 'token',
        },
        {
          type: 'QUICK_REPLY',
          text: 'Stop messages',
        },
      ],
    },
    HI: {
      body: 'ATOL की सूचना\n{{announcement_text}}\n- {{sender_name}}, ATOL',
      buttons: [
        {
          type: 'URL',
          text: 'Read more',
          variable: 'token',
        },
        {
          type: 'QUICK_REPLY',
          text: 'संदेश बंद करें',
        },
      ],
    },
  },
  {
    wa: 'WA-28',
    code: 'client_feedback',
    category: 'UTILITY',
    EN: {
      body: 'Thank you for choosing ATOL. Your load {{req_no}} from {{route}} was delivered by {{vehicle}}.\nHow was the service?',
      buttons: [
        {
          type: 'QUICK_REPLY',
          text: 'Good',
        },
        {
          type: 'QUICK_REPLY',
          text: 'Okay',
        },
        {
          type: 'QUICK_REPLY',
          text: 'Poor',
        },
      ],
    },
    HI: {
      body: 'ATOL को चुनने के लिए धन्यवाद। {{route}} का आपका माल {{req_no}}, {{vehicle}} से पहुँचाया गया।\nसेवा कैसी रही?',
      buttons: [
        {
          type: 'QUICK_REPLY',
          text: 'अच्छा',
        },
        {
          type: 'QUICK_REPLY',
          text: 'ठीक',
        },
        {
          type: 'QUICK_REPLY',
          text: 'खराब',
        },
      ],
    },
  },
  {
    wa: 'WA-29',
    code: 'document_expiry',
    category: 'UTILITY',
    EN: {
      body: '{{vendor_name}}, the {{document_type}} for vehicle {{vehicle_no}} expires on {{expiry_date}}.\nPlease upload the new copy in the app so your vehicle stays eligible.',
      buttons: [
        {
          type: 'URL',
          text: 'Upload document',
          variable: 'token',
        },
      ],
    },
    HI: {
      body: '{{vendor_name}}, गाड़ी {{vehicle_no}} का {{document_type}} {{expiry_date}} को खत्म हो रहा है।\nकृपया ऐप में नई कॉपी डालें ताकि आपकी गाड़ी चलती रहे।',
      buttons: [
        {
          type: 'URL',
          text: 'Upload document',
          variable: 'token',
        },
      ],
    },
  },
  {
    wa: 'WA-30',
    code: 'vendor_reactivation',
    category: 'MARKETING',
    EN: {
      body: "Hello {{vendor_name}}, ATOL has new vehicle requirements on {{routes}}.\nYou have not sent a rate for {{inactive_days}} days. Open the app to see today's requirements.",
      buttons: [
        {
          type: 'URL',
          text: 'Open app',
          variable: 'token',
        },
        {
          type: 'QUICK_REPLY',
          text: 'Stop messages',
        },
      ],
    },
    HI: {
      body: 'नमस्ते {{vendor_name}}, {{routes}} पर ATOL की नई गाड़ी की रिक्वायरमेंट हैं।\nआपने {{inactive_days}} दिन से रेट नहीं भेजा है। आज की रिक्वायरमेंट देखने के लिए ऐप खोलें।',
      buttons: [
        {
          type: 'URL',
          text: 'Open app',
          variable: 'token',
        },
        {
          type: 'QUICK_REPLY',
          text: 'Stop messages',
        },
      ],
    },
  },
  {
    wa: 'WA-31',
    code: 'vendor_leaderboard',
    category: 'MARKETING',
    EN: {
      body: 'ATOL Partner ranking for {{month}}: you are number {{rank}} among {{total}} partners.\nQuick replies and fair rates move you up. See the full ranking in the app.',
      buttons: [
        {
          type: 'URL',
          text: 'See ranking',
          variable: 'token',
        },
      ],
    },
    HI: {
      body: '{{month}} की ATOL Partner रैंकिंग: {{total}} पार्टनर में आप {{rank}} नंबर पर हैं।\nजल्दी जवाब और सही रेट से आप ऊपर आ सकते हैं। पूरी रैंकिंग ऐप में देखें।',
      buttons: [
        {
          type: 'URL',
          text: 'See ranking',
          variable: 'token',
        },
      ],
    },
  },
  {
    wa: 'WA-32',
    code: 'approval_request',
    category: 'UTILITY',
    EN: {
      body: 'Approval needed: {{approval_type}} for {{subject}}.\nRequested by {{requester}} at {{request_time}}. Please review in the app.',
      buttons: [
        {
          type: 'URL',
          text: 'Review and approve',
          variable: 'token',
        },
      ],
    },
    HI: {
      body: 'मंज़ूरी चाहिए: {{subject}} के लिए {{approval_type}}।\n{{requester}} ने {{request_time}} पर माँगी है। कृपया ऐप में देखें।',
      buttons: [
        {
          type: 'URL',
          text: 'Review and approve',
          variable: 'token',
        },
      ],
    },
  },
  {
    wa: 'WA-33',
    code: 'approval_decision',
    category: 'UTILITY',
    EN: {
      body: 'Your request for {{subject}} was {{decision}} by {{approver}}.\nNote: {{note}}',
      buttons: [],
    },
    HI: {
      body: '{{subject}} के लिए आपका अनुरोध {{approver}} ने {{decision}} कर दिया।\nटिप्पणी: {{note}}',
      buttons: [],
    },
  },
];
