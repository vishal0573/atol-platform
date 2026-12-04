import { PrismaClient } from '@prisma/client';

/**
 * Sprint 6 reference data (idempotent): permission grants added to the seed matrix (docs/product/03 sections 4.1 and
 * 4.4), the SMS DLT template rows (docs/design/05 section 5), the guided tours and help-video catalogue
 * (docs/design/07). Nothing here is demo data, so it also runs in production.
 */

/** Grants per role code (no new permission codes; D-72). `docs.manage` for the partner is by ownership, not a code. */
export const S6_GRANTS: Record<string, string[]> = {
  ADMIN: ['announce.send'],
  MD: ['announce.send', 'docs.manage'],
  DIRECTOR: ['announce.send', 'docs.manage'],
  CMO: ['announce.send', 'docs.manage'],
  CFO: ['docs.manage'],
  VP: ['announce.send', 'docs.manage'],
  GM: ['announce.send', 'docs.manage'],
  ZONAL_HEAD: ['announce.send', 'docs.manage'],
  RM: ['announce.send', 'docs.manage'],
  BRANCH_MANAGER: ['announce.send', 'docs.manage'],
  OPS_EXEC: ['docs.manage', 'maps.view', 'quotes.assist'],
  MKT_EXEC: ['docs.manage', 'maps.view'],
  FIN_EXEC: ['docs.manage'],
};

interface SmsSeed {
  code: string;
  EN: string;
  HI: string;
}

/** DLT texts; `{#var#}` becomes `{{vN}}` for our own rendering. Sender id and template ids come from the DLT portal. */
const SMS: SmsSeed[] = [
  {
    code: 'sms_otp',
    EN: '{#var#} is your ATOL login OTP. Do not share it. Valid for 10 min.',
    HI: '{#var#} आपका ATOL लॉगिन OTP है। किसी को न बताएँ। 10 मिनट मान्य।',
  },
  {
    code: 'sms_requirement_urgent',
    EN: 'ATOL requirement {#var#}: {#var#}, {#var#}. Quote by {#var#}. Open app or call {#var#}.',
    HI: 'ATOL रिक्वायरमेंट {#var#}: {#var#}, {#var#}। {#var#} तक रेट भेजें। कॉल {#var#}।',
  },
  {
    code: 'sms_broker_selected',
    EN: 'ATOL: You are selected for {#var#}, rate {#var#}. Send vehicle details in the app or call {#var#}.',
    HI: 'ATOL: {#var#} के लिए आप चुने गए, रेट {#var#}। गाड़ी की जानकारी ऐप में भेजें या {#var#} पर कॉल करें।',
  },
  {
    code: 'sms_requirement_cancelled',
    EN: 'ATOL: Requirement {#var#} is cancelled. Do not send the vehicle.',
    HI: 'ATOL: रिक्वायरमेंट {#var#} रद्द है। गाड़ी न भेजें।',
  },
  {
    code: 'sms_vehicle_pending',
    EN: 'ATOL: Vehicle details for {#var#} pending. Send now or call {#var#}.',
    HI: 'ATOL: {#var#} की गाड़ी की जानकारी बाकी है। अभी भेजें या {#var#} पर कॉल करें।',
  },
  {
    code: 'sms_escalation',
    EN: 'ATOL ESCALATION L{#var#}: {#var#} {#var#} overdue {#var#} min. Please act.',
    HI: 'ATOL एस्केलेशन स्तर {#var#}: {#var#} {#var#}, {#var#} मिनट देर। कार्रवाई करें।',
  },
  {
    code: 'sms_new_device',
    EN: 'ATOL: Your account was opened on a new phone. If not you, call {#var#}.',
    HI: 'ATOL: आपका अकाउंट नए फ़ोन पर खुला। आप नहीं थे तो {#var#} पर कॉल करें।',
  },
];

interface TourStep {
  n: number;
  screen: string;
  hi: string;
  en: string;
}
interface TourSeed {
  code: string;
  app: string;
  roleKey: string;
  steps: TourStep[];
}

const step = (n: number, screen: string, hi: string, en: string): TourStep => ({
  n,
  screen,
  hi,
  en,
});

/** Guided tours (docs/design/07 section 4). Texts under 20 words per step; the last step shows helpdesk and videos. */
const TOURS: TourSeed[] = [
  {
    code: 'tour.partner.v1',
    app: 'partner',
    roleKey: 'vendor',
    steps: [
      step(
        1,
        'P-DSH-01',
        'यहाँ ATOL की नई रिक्वायरमेंट आती हैं। कार्ड दबाकर खोलें।',
        'New ATOL requirements come here. Tap a card to open it.',
      ),
      step(
        2,
        'P-DSH-01',
        'यह "कोटेशन भेजने का समय" है। इससे पहले रेट भेजें।',
        'This is the quote-by time. Send your rate before it ends.',
      ),
      step(
        3,
        'P-QUO-02',
        'रेट अंकों में लिखें, या माइक दबाकर बोलें।',
        'Type the rate in numbers, or tap the mic and speak.',
      ),
      step(
        4,
        'P-QUO-02',
        '"कोटेशन भेजें" दबाएँ। समय खत्म होने से पहले आप बदल भी सकते हैं।',
        'Tap "Submit quotation". You can change it before time ends.',
      ),
      step(
        5,
        'BOTTOM-BAR',
        '"मेरे कोटेशन" में आपके सारे रेट दिखते हैं। मदद के लिए Profile में कॉल बटन है।',
        '"My quotes" shows all your rates. Help and call are in Profile.',
      ),
    ],
  },
  {
    code: 'tour.team.ops.v1',
    app: 'team',
    roleKey: 'ops',
    steps: [
      step(
        1,
        'T-ESC-01',
        'आपके सारे काम टाइमर के साथ यहाँ हैं। लाल मतलब देर।',
        'All your tasks are here with timers. Red means late.',
      ),
      step(
        2,
        'T-ESC-02',
        'काम खोलकर "देख लिया" दबाएँ, ताकि बात ऊपर न जाए।',
        'Open a task and tap "Acknowledge" so it does not escalate.',
      ),
      step(
        3,
        'T-QUO-01',
        'हर ब्रोकर की स्थिति: भेजा, देखा, कॉल किया, कोटेशन आया।',
        "Each broker's status: sent, seen, called, quoted.",
      ),
      step(
        4,
        'T-QUO-02',
        'ब्रोकर का फ़ोन आए तो उसका रेट यहाँ बोलकर लिखें।',
        'When a broker phones, enter their rate here, even by voice.',
      ),
      step(
        5,
        'T-PLC-04',
        'गाड़ी नंबर और ड्राइवर का मोबाइल डालकर गाड़ी पक्की करें।',
        'Enter vehicle number and driver mobile to confirm the vehicle.',
      ),
      step(
        6,
        'MORE',
        'वेंडर खोजें और अपनी गाड़ियों की उपलब्धता यहाँ है।',
        'Vendor finder and own-fleet availability are here.',
      ),
    ],
  },
  {
    code: 'tour.team.mkt.v1',
    app: 'team',
    roleKey: 'mkt',
    steps: [
      step(
        1,
        'T-ENQ-01',
        'आपकी एन्क्वायरी और उनके टाइमर यहाँ हैं। लाल मतलब देर।',
        'Your enquiries and their timers are here. Red means late.',
      ),
      step(
        2,
        'T-ENQ-02',
        'नई एन्क्वायरी स्टेप में भरें, या पिछली एन्क्वायरी कॉपी करें।',
        'Create an enquiry step by step, or copy a previous one.',
      ),
      step(
        3,
        'T-ENQ-04',
        'ग्राहक का मैसेज चिपकाएँ और फ़ॉर्म अपने-आप भरवाएँ। भेजने से पहले जाँचें।',
        'Paste the customer message to fill the form. Check it before posting.',
      ),
      step(
        4,
        'T-ENQ-03',
        'कोटेशन और बेंचमार्क साथ में देखें। लाल रेट सामान्य से ऊपर है।',
        'See quotes next to the benchmark. A red rate is above the usual.',
      ),
      step(
        5,
        'T-ENQ-03',
        'ग्राहक को रेट भेजते ही "रेट भेजा" दबाएँ, ताकि "रेट अपडेट नहीं" अलर्ट न आए।',
        'Tap "Rate sent" as soon as you send the rate, so no "rate not updated" alert starts.',
      ),
      step(
        6,
        'T-INB-02',
        'इनबॉक्स में AI ड्राफ्ट जवाब मिलता है। आप जाँचकर ही भेजते हैं।',
        'The inbox gives AI draft replies. You check and send them yourself.',
      ),
    ],
  },
  {
    code: 'tour.web.v1',
    app: 'web',
    roleKey: 'all',
    steps: [
      step(
        1,
        'W-DSH-01',
        'यह आपका डैशबोर्ड है। आज की मुख्य संख्याएँ यहाँ दिखती हैं; किसी भी संख्या को दबाकर सूची खोलें।',
        "This is your dashboard. Today's key numbers are here; click any number to open its list.",
      ),
      step(
        2,
        'W-MENU',
        'बाईं ओर का मेनू आपके काम के हिसाब से है। यहाँ से पूछताछ, प्लेसमेंट, रेट और रिपोर्ट खोलें।',
        'The menu on the left follows your role. Open enquiries, placements, rates and reports from here.',
      ),
      step(
        3,
        'W-BELL',
        'ऊपर की घंटी में नई सूचनाएँ आती हैं। लाल संख्या का मतलब है कि कुछ देखना बाकी है।',
        'The bell at the top shows new notifications. A red number means something needs a look.',
      ),
      step(
        4,
        'W-HELP',
        'किसी भी समय "?" बटन दबाएँ। मदद के वीडियो और हेल्पडेस्क का नंबर वहाँ मिलेगा।',
        'Press the "?" button any time for help videos and the helpdesk number.',
      ),
      step(
        5,
        'W-LANG',
        'ऊपर EN / हिन्दी बटन से भाषा बदलें। यह पूरे पोर्टल पर लागू होती है।',
        'Use the EN / हिन्दी switch at the top to change language across the portal.',
      ),
    ],
  },
  {
    code: 'tour.mgmt.v1',
    app: 'management',
    roleKey: 'all',
    steps: [
      step(
        1,
        'M-DSH-01',
        'आपके एरिया की पूरी स्थिति एक नज़र में। किसी भी संख्या को दबाकर सूची देखें।',
        'Your area at a glance. Tap any number to see the list.',
      ),
      step(
        2,
        'M-DSH-02',
        'सुबह की AI ब्रीफिंग। यह सिर्फ़ सारांश है, आँकड़े सूची में जाँचें।',
        'The morning AI briefing. It is a summary; check figures in the lists.',
      ),
      step(
        3,
        'M-APR-01',
        'मंज़ूरियाँ एक टैप में। रकम देखकर मंज़ूर या मना करें।',
        'Approvals in one tap. Check the amount, then approve or reject.',
      ),
      step(
        4,
        'M-ESC-01',
        'ऊपर आए मामले। देखें, किसी को दें, या सीधे कॉल करें।',
        'Escalated items. Acknowledge, reassign, or call directly.',
      ),
      step(
        5,
        'M-INB-01',
        'बिना जवाब के ईमेल और WhatsApp। जवाब दें या किसी को सौंपें।',
        'Unanswered emails and WhatsApp. Reply or assign.',
      ),
      step(
        6,
        'MORE',
        'वेंडर खोजें, घोषणा भेजें, और (बाद में) सवाल पूछें।',
        'Vendor finder, announcements and (later) ask a question.',
      ),
    ],
  },
];

/**
 * Help videos: the top-10 of docs/design/07 section 5 plus the 15 scripted in docs/training/video-scripts.md (keys V-P, V-T,
 * V-M, V-W). PLACEHOLDER rows: inactive with no url or file until the recording is made; an admin then links it in
 * Help > Videos and activates it. The seed never touches a row that has a recording (active, url or file).
 */
const VIDEOS: { screenKey: string; EN: string; HI: string }[] = [
  { screenKey: 'V-P-01', EN: 'How to sign in', HI: 'ऐप में लॉगिन कैसे करें' },
  { screenKey: 'V-P-02', EN: 'Send a quote in one minute', HI: '1 मिनट में कोटेशन भेजें' },
  { screenKey: 'V-P-03', EN: 'Quote from WhatsApp in one tap', HI: 'WhatsApp से एक टैप में रेट भेजें' },
  { screenKey: 'V-P-04', EN: 'What if there is no internet', HI: 'इंटरनेट न हो तो क्या होगा' },
  {
    screenKey: 'V-P-05',
    EN: 'Add vehicle and driver when selected',
    HI: 'चुने जाने पर गाड़ी और ड्राइवर जोड़ें',
  },
  {
    screenKey: 'V-T-01',
    EN: 'See your tasks and acknowledge',
    HI: 'अपना काम देखें और "देख लिया" दबाएँ',
  },
  {
    screenKey: 'V-T-02',
    EN: 'Enter a rate for a broker after a call',
    HI: 'ब्रोकर के कॉल पर उसका रेट लिखें',
  },
  { screenKey: 'V-T-03', EN: 'Post a new enquiry or placement', HI: 'नया एन्क्वायरी या प्लेसमेंट डालें' },
  { screenKey: 'V-M-01', EN: 'Tasks and escalations', HI: 'काम और एस्केलेशन' },
  {
    screenKey: 'V-M-02',
    EN: 'Morning briefing and asking questions',
    HI: 'सुबह की ब्रीफिंग और सवाल पूछना',
  },
  { screenKey: 'V-P-06', EN: 'Change or withdraw a quote', HI: 'कोटेशन बदलें या वापस लें' },
  { screenKey: 'V-P-07', EN: 'Enter a rate by voice', HI: 'बोलकर रेट डालें' },
  { screenKey: 'V-P-09', EN: 'My score and ranking', HI: 'मेरा स्कोर और रैंकिंग' },
  { screenKey: 'V-T-06', EN: 'Confirm the vehicle (web)', HI: 'गाड़ी पक्की करें (वेब)' },
  {
    screenKey: 'V-T-07',
    EN: 'Mark the rate as sent to the client (web)',
    HI: 'रेट क्लाइंट को भेजा, यह दर्ज करें (वेब)',
  },
  { screenKey: 'V-M-03', EN: 'Your dashboard and funnels', HI: 'आपका डैशबोर्ड और फ़नल' },
  {
    screenKey: 'V-W-03',
    EN: 'Create users, give roles, sign out a device (web)',
    HI: 'यूज़र बनाएँ, रोल दें, फ़ोन लॉगआउट करें',
  },
];

export async function seedS6(prisma: PrismaClient): Promise<void> {
  let n = 0;
  for (const t of SMS) {
    for (const language of ['EN', 'HI'] as const) {
      const body = t[language].replace(/{#var#}/g, () => `{{v${++n}}}`);
      n = 0;
      const variables = [...body.matchAll(/{{(v\d+)}}/g)].map((m) => m[1] as string);
      const existing = await prisma.messageTemplate.findUnique({
        where: { code_language: { code: t.code, language } },
        select: { id: true, providerStatus: true },
      });
      if (!existing) {
        // DRAFT until the DLT template id is entered (providerTemplateId) and the status set to APPROVED
        await prisma.messageTemplate.create({
          data: {
            code: t.code,
            language,
            channel: 'SMS',
            category: t.code === 'sms_otp' ? 'AUTHENTICATION' : 'UTILITY',
            body,
            variables,
            providerStatus: 'DRAFT',
          },
        });
      } else if (existing.providerStatus === 'DRAFT') {
        await prisma.messageTemplate.update({
          where: { id: existing.id },
          data: { body, variables },
        });
      }
    }
  }
  for (const t of TOURS) {
    await prisma.helpTour.upsert({
      where: { code: t.code },
      create: { code: t.code, app: t.app, roleKey: t.roleKey, steps: t.steps as never },
      update: { app: t.app, roleKey: t.roleKey, steps: t.steps as never },
    });
  }
  for (const v of VIDEOS) {
    for (const language of ['EN', 'HI'] as const) {
      await prisma.helpVideo.upsert({
        where: { screenKey_language: { screenKey: v.screenKey, language } },
        create: { screenKey: v.screenKey, language, title: v[language], isActive: false },
        update: {},
      });
      // keep placeholder titles in step with the scripts, but never touch a row that already has a recording
      await prisma.helpVideo.updateMany({
        where: { screenKey: v.screenKey, language, isActive: false, url: null, fileId: null },
        data: { title: v[language] },
      });
    }
  }
}
