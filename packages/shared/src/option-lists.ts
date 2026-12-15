// Admin-managed option lists (D-114). The catalogue lives here once: the API seeds missing rows from it at
// startup, the web falls back to it while the lists load, and tests check the two stay in step.
//
// FIXED lists mirror a Prisma enum the code branches on: admins may relabel and reorder, never add or hide.
// OPEN lists are stored as plain strings: admins may add, relabel, reorder and hide. `system` rows are the
// ones the code relies on (fixed code, never deleted, can still be relabelled or hidden).

export type OptionListKind = 'fixed' | 'open';

export interface OptionSeed {
  code: string;
  label: string;
  labelHi: string;
  /** Open lists only: the code is relied on by the application (fixed lists are always system). */
  system?: boolean;
}

export interface OptionListDef {
  key: string;
  kind: OptionListKind;
  seeds: readonly OptionSeed[];
}

const s = (code: string, label: string, labelHi: string, system?: boolean): OptionSeed => ({
  code,
  label,
  labelHi,
  ...(system ? { system: true } : {}),
});

/** Name -> code: upper case, runs of other characters become one underscore. */
export const toOptionCode = (name: string): string =>
  name
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

const STATES: ReadonlyArray<readonly [string, string]> = [
  ['Andaman and Nicobar Islands', 'अंडमान और निकोबार द्वीप समूह'],
  ['Andhra Pradesh', 'आंध्र प्रदेश'],
  ['Arunachal Pradesh', 'अरुणाचल प्रदेश'],
  ['Assam', 'असम'],
  ['Bihar', 'बिहार'],
  ['Chandigarh', 'चंडीगढ़'],
  ['Chhattisgarh', 'छत्तीसगढ़'],
  ['Dadra and Nagar Haveli and Daman and Diu', 'दादरा और नगर हवेली और दमन और दीव'],
  ['Delhi', 'दिल्ली'],
  ['Goa', 'गोवा'],
  ['Gujarat', 'गुजरात'],
  ['Haryana', 'हरियाणा'],
  ['Himachal Pradesh', 'हिमाचल प्रदेश'],
  ['Jammu and Kashmir', 'जम्मू और कश्मीर'],
  ['Jharkhand', 'झारखंड'],
  ['Karnataka', 'कर्नाटक'],
  ['Kerala', 'केरल'],
  ['Ladakh', 'लद्दाख'],
  ['Lakshadweep', 'लक्षद्वीप'],
  ['Madhya Pradesh', 'मध्य प्रदेश'],
  ['Maharashtra', 'महाराष्ट्र'],
  ['Manipur', 'मणिपुर'],
  ['Meghalaya', 'मेघालय'],
  ['Mizoram', 'मिज़ोरम'],
  ['Nagaland', 'नागालैंड'],
  ['Odisha', 'ओडिशा'],
  ['Puducherry', 'पुदुच्चेरी'],
  ['Punjab', 'पंजाब'],
  ['Rajasthan', 'राजस्थान'],
  ['Sikkim', 'सिक्किम'],
  ['Tamil Nadu', 'तमिलनाडु'],
  ['Telangana', 'तेलंगाना'],
  ['Tripura', 'त्रिपुरा'],
  ['Uttar Pradesh', 'उत्तर प्रदेश'],
  ['Uttarakhand', 'उत्तराखंड'],
  ['West Bengal', 'पश्चिम बंगाल'],
];

export const OPTION_LISTS = [
  // ---------------------------------------------------------------- fixed (backed by Prisma enums)
  {
    key: 'ENQUIRY_TYPE',
    kind: 'fixed',
    seeds: [
      s('SINGLE', 'Single vehicle', 'एक गाड़ी'),
      s('MULTIPLE', 'Multiple vehicles', 'कई गाड़ियाँ'),
      s('RFQ', 'Large (RFQ)', 'बड़ी (RFQ)'),
      s('CONTRACT', 'Contract', 'कॉन्ट्रैक्ट'),
    ],
  },
  {
    key: 'ENQUIRY_DURATION',
    kind: 'fixed',
    seeds: [
      s('IMMEDIATE', 'Immediate', 'तुरंत'),
      s('M3', '3 months', '3 महीने'),
      s('M6', '6 months', '6 महीने'),
      s('M12', '12 months', '12 महीने'),
      s('CUSTOM', 'Other (1 to 60 months)', 'अन्य (1 से 60 महीने)'),
    ],
  },
  {
    key: 'PRIORITY',
    kind: 'fixed',
    seeds: [
      s('NORMAL', 'Normal', 'सामान्य'),
      s('URGENT', 'Urgent', 'ज़रूरी'),
      s('CRITICAL', 'Critical', 'बहुत ज़रूरी'),
    ],
  },
  {
    key: 'VENDOR_TYPE',
    kind: 'fixed',
    seeds: [
      s('OWNER', 'Lorry owner', 'गाड़ी मालिक'),
      s('BROKER', 'Broker', 'ब्रोकर'),
      s('BROKER_OWNER', 'Broker-cum-owner', 'ब्रोकर और मालिक दोनों'),
    ],
  },
  {
    key: 'FOLLOWUP_KIND',
    kind: 'fixed',
    seeds: [
      s('CALLBACK', 'Call back', 'वापस कॉल'),
      s('PROMISED_RATE', 'Promised rate', 'वादा किया रेट'),
      s('CONTRACT_RENEWAL', 'Contract renewal', 'कॉन्ट्रैक्ट नवीनीकरण'),
      s('OTHER', 'Other', 'अन्य'),
    ],
  },
  {
    key: 'BLACKLIST_KIND',
    kind: 'fixed',
    seeds: [
      s('BLACKLIST', 'Blacklist', 'ब्लैकलिस्ट'),
      s('SUSPENSION', 'Suspension', 'कुछ समय के लिए रोक'),
    ],
  },
  {
    key: 'AVAILABILITY',
    kind: 'fixed',
    seeds: [
      s('NOW', 'Available now', 'अभी उपलब्ध'),
      s('FROM_DATE', 'From a date', 'किसी तारीख से'),
      s('NOT_AVAILABLE', 'Not available', 'उपलब्ध नहीं'),
    ],
  },
  {
    key: 'EMAIL_CATEGORY',
    kind: 'fixed',
    seeds: [
      s('ENQUIRY', 'Enquiry', 'इन्क्वायरी'),
      s('RATE_REQUEST', 'Rate request', 'रेट की माँग'),
      s('VENDOR_RATE', 'Vendor rate', 'वेंडर रेट'),
      s('CLIENT_FOLLOWUP', 'Client follow-up', 'क्लाइंट फॉलो-अप'),
      s('COMPLAINT', 'Complaint', 'शिकायत'),
      s('PAYMENT', 'Payment', 'पेमेंट'),
      s('OTHER', 'Other', 'अन्य'),
    ],
  },
  {
    key: 'REASON_TYPE',
    kind: 'fixed',
    seeds: [
      s('CANCEL', 'Cancel', 'रद्द'),
      s('FAIL', 'Fail', 'असफल'),
      s('LOST', 'Lost', 'हारा हुआ'),
      s('BLACKLIST', 'Blacklist', 'ब्लैकलिस्ट'),
      s('LATE_QUOTE', 'Late quote', 'देर से कोटेशन'),
      s('CLOSE', 'Close', 'बंद करना'),
      s('BACKOUT', 'Back out', 'पीछे हटना'),
      s('PAUSE', 'Pause', 'रोकना'),
    ],
  },
  // ---------------------------------------------------------------- open (stored as strings)
  {
    key: 'STATE',
    kind: 'open',
    // Location.state keeps storing the English name, exactly as today; it is checked against the active labels.
    seeds: STATES.map(([name, hi]) => s(toOptionCode(name), name, hi)),
  },
  {
    key: 'DOC_TYPE',
    kind: 'open',
    seeds: [
      s('RC', 'RC', 'RC', true),
      s('INSURANCE', 'Insurance', 'बीमा', true),
      s('PUC', 'PUC', 'PUC', true),
      s('FITNESS', 'Fitness certificate', 'फ़िटनेस सर्टिफ़िकेट', true),
      s('PERMIT', 'Permit', 'परमिट', true),
      s('DL', 'Driving licence', 'ड्राइविंग लाइसेंस', true),
      s('PAN', 'PAN', 'PAN', true),
      s('GST', 'GST certificate', 'GST सर्टिफ़िकेट', true),
      s('AGREEMENT', 'Agreement', 'एग्रीमेंट', true),
      s('KYC', 'KYC', 'KYC', true),
      s('OTHER', 'Other', 'अन्य', true),
    ],
  },
  {
    key: 'RATE_SENT_CHANNEL',
    kind: 'open',
    seeds: [
      s('WHATSAPP', 'WhatsApp', 'व्हाट्सऐप'),
      s('EMAIL', 'Email', 'ईमेल'),
      s('PHONE', 'Phone call', 'फ़ोन कॉल'),
      s('IN_PERSON', 'In person', 'आमने-सामने'),
    ],
  },
  {
    key: 'VEHICLE_CATEGORY',
    kind: 'open',
    seeds: [
      s('CONTAINER', 'Container', 'कंटेनर', true),
      s('OPEN', 'Open body', 'खुली बॉडी', true),
      s('TRAILER', 'Trailer', 'ट्रेलर', true),
      s('TANKER', 'Tanker', 'टैंकर', true),
    ],
  },
  {
    key: 'MATERIAL',
    kind: 'open',
    seeds: [
      s('CEMENT', 'Cement', 'सीमेंट'),
      s('STEEL', 'Steel', 'स्टील'),
      s('COAL', 'Coal', 'कोयला'),
      s('FERTILIZER', 'Fertilizer', 'खाद'),
      s('FOOD_GRAINS', 'Food grains', 'अनाज'),
      s('RICE', 'Rice', 'चावल'),
      s('WHEAT', 'Wheat', 'गेहूँ'),
      s('SUGAR', 'Sugar', 'चीनी'),
      s('EDIBLE_OIL', 'Edible oil', 'खाद्य तेल'),
      s('CHEMICALS', 'Chemicals', 'रसायन'),
      s('FMCG', 'FMCG goods', 'FMCG सामान'),
      s('AUTO_PARTS', 'Auto parts', 'ऑटो पार्ट्स'),
      s('TEXTILES', 'Textiles', 'कपड़ा'),
      s('MACHINERY', 'Machinery', 'मशीनरी'),
      s('ELECTRONICS', 'Electronics', 'इलेक्ट्रॉनिक्स'),
      s('PIPES', 'Pipes', 'पाइप'),
      s('BRICKS', 'Bricks', 'ईंट'),
      s('SAND', 'Sand', 'रेत'),
      s('TIMBER', 'Timber', 'लकड़ी'),
      s('PHARMA', 'Pharmaceuticals', 'दवाइयाँ'),
      s('PAPER', 'Paper', 'कागज़'),
      s('PLASTIC', 'Plastic granules', 'प्लास्टिक दाने'),
      s('SCRAP', 'Scrap', 'कबाड़'),
      s('COTTON', 'Cotton', 'कपास'),
      s('GENERAL_GOODS', 'General goods', 'सामान्य माल'),
    ],
  },
  {
    key: 'VEHICLE_BODY',
    kind: 'open',
    seeds: [
      s('CLOSED', 'Closed', 'बंद'),
      s('OPEN_BODY', 'Open', 'खुली'),
      s('HALF_BODY', 'Half body', 'हाफ़ बॉडी'),
      s('FULL_BODY', 'Full body', 'फ़ुल बॉडी'),
      s('FLATBED', 'Flatbed', 'फ़्लैटबेड'),
      s('LOW_BED', 'Low bed', 'लो बेड'),
      s('TIPPER', 'Tipper', 'टिपर'),
      s('REEFER', 'Refrigerated', 'रेफ़्रिजरेटेड'),
    ],
  },
  {
    key: 'VEHICLE_AXLE',
    kind: 'open',
    seeds: [
      s('SINGLE', 'Single axle', 'सिंगल एक्सल'),
      s('MULTI', 'Multi-axle', 'मल्टी एक्सल'),
      s('TANDEM', 'Tandem axle', 'टैंडम एक्सल'),
      s('TRI', 'Tri-axle', 'ट्राई एक्सल'),
    ],
  },
] as const satisfies readonly OptionListDef[];

export type OptionListKey = (typeof OPTION_LISTS)[number]['key'];

export const OPTION_LIST_KEYS = OPTION_LISTS.map((l) => l.key) as readonly OptionListKey[];

export const OPTION_CODE_PATTERN = /^[A-Z0-9_]{2,40}$/;

export const optionListDef = (key: string): OptionListDef | undefined =>
  OPTION_LISTS.find((l) => l.key === key);

export const isOptionListKey = (key: string): key is OptionListKey =>
  optionListDef(key) !== undefined;

/** Every seed row of the catalogue, flattened, in the order each list shows by default (sortOrder spaced by 10). */
export function optionSeedRows(): Array<{
  listKey: string;
  code: string;
  label: string;
  labelHi: string;
  sortOrder: number;
  isSystem: boolean;
}> {
  return OPTION_LISTS.flatMap((l) =>
    (l.seeds as readonly OptionSeed[]).map((seed, i) => ({
      listKey: l.key,
      code: seed.code,
      label: seed.label,
      labelHi: seed.labelHi,
      sortOrder: (i + 1) * 10,
      isSystem: l.kind === 'fixed' || seed.system === true,
    })),
  );
}
