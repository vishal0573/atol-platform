/**
 * Rule-based reader of a vendor's WhatsApp rate message (ATOL-620, M17 US-M17-04). It is the fallback when AI is
 * off and the first pass when it is on. It understands "rate 42000 loading extra", "45k", "23.5", "45 hazar",
 * Hindi and Hinglish number words ("pachpan hazar", "dedh lakh", "sava lakh", "dhai hazar", "saadhe paintalis
 * hazar") and Devanagari digits. It never guesses between several different amounts: the caller then needs AI or a person.
 */

export const MIN_RATE_RUPEES = 1_000;
export const MAX_RATE_RUPEES = 1_000_000;

export interface ParsedRate {
  rupees: number;
  /** 0 to 1: how sure the rule is that this number is the freight rate */
  confidence: number;
  /** The text the rate came from */
  span: string;
  how: 'DIGITS' | 'K' | 'THOUSANDS_WORD' | 'LAKH_WORD' | 'SPOKEN' | 'DECIMAL_THOUSANDS';
}

export interface ParsedMessage {
  /** "gaadi nahi hai", "NA": the vendor cannot supply */
  notAvailable: boolean;
  rates: ParsedRate[];
  /** More than one different amount: nothing is chosen */
  ambiguous: boolean;
  qty: number | null;
  /** "loading extra", "toll extra" and similar words kept for the quote remarks */
  remarks: string | null;
}

const DEVANAGARI = '०१२३४५६७८९';

// ---------------------------------------------------------------- spoken numbers (Roman Hindi and Devanagari)

/** Hindi number words 1 to 99 in Roman and Devanagari spellings vendors use: [value, ...spellings]. */
const WORDS: [number, ...string[]][] = [
  [1, 'ek', 'एक'],
  [2, 'do', 'दो'],
  [3, 'teen', 'tin', 'तीन'],
  [4, 'char', 'chaar', 'चार'],
  [5, 'panch', 'paanch', 'पांच', 'पाँच'],
  [6, 'chhe', 'che', 'chhah', 'छह'],
  [7, 'saat', 'sat', 'सात'],
  [8, 'aath', 'ath', 'आठ'],
  [9, 'nau', 'नौ'],
  [10, 'das', 'दस'],
  [11, 'gyarah', 'gyaarah', 'ग्यारह'],
  [12, 'barah', 'baarah', 'बारह'],
  [13, 'terah', 'tera', 'तेरह'],
  [14, 'chaudah', 'चौदह'],
  [15, 'pandrah', 'pandra', 'पंद्रह'],
  [16, 'solah', 'sola', 'सोलह'],
  [17, 'satrah', 'satra', 'सत्रह'],
  [18, 'atharah', 'athara', 'अठारह'],
  [19, 'unnis', 'unnees', 'उन्नीस'],
  [20, 'bees', 'bis', 'बीस'],
  [21, 'ikkis', 'ikkees', 'इक्कीस'],
  [22, 'baees', 'bais', 'बाईस'],
  [23, 'teis', 'tevis', 'तेईस'],
  [24, 'chaubis', 'chaubees', 'चौबीस'],
  [25, 'pachis', 'pachchis', 'pachees', 'पच्चीस'],
  [26, 'chhabbis', 'chhabbees', 'छब्बीस'],
  [27, 'sattais', 'sattaees', 'सत्ताईस'],
  [28, 'atthais', 'atthaees', 'अट्ठाईस'],
  [29, 'untis', 'unatees', 'उनतीस'],
  [30, 'tis', 'tees', 'तीस'],
  [31, 'ikatis', 'इकतीस'],
  [32, 'battis', 'battees', 'बत्तीस'],
  [33, 'taintis', 'तैंतीस'],
  [34, 'chauntis', 'चौंतीस'],
  [35, 'paintis', 'paintees', 'पैंतीस'],
  [36, 'chhattis', 'chhatees', 'छत्तीस'],
  [37, 'saintis', 'सैंतीस'],
  [38, 'adtis', 'अड़तीस'],
  [39, 'untalis', 'उनतालीस'],
  [40, 'chalis', 'chaalis', 'चालीस'],
  [41, 'iktalis', 'इकतालीस'],
  [42, 'bayalis', 'बयालीस'],
  [43, 'tentalis', 'taintalis', 'तैंतालीस'],
  [44, 'chauwalis', 'chavalis', 'चौवालीस'],
  [45, 'paintalis', 'paintaalis', 'paitalis', 'पैंतालीस'],
  [46, 'chiyalis', 'छियालीस'],
  [47, 'saintalis', 'सैंतालीस'],
  [48, 'adtalis', 'अड़तालीस'],
  [49, 'unchas', 'unanchas', 'उनचास'],
  [50, 'pachas', 'pachaas', 'पचास'],
  [51, 'ikyavan', 'इक्यावन'],
  [52, 'bavan', 'बावन'],
  [53, 'tirpan', 'तिरपन'],
  [54, 'chauwan', 'चौवन'],
  [55, 'pachpan', 'पचपन'],
  [56, 'chhappan', 'छप्पन'],
  [57, 'sattavan', 'सत्तावन'],
  [58, 'athavan', 'अट्ठावन'],
  [59, 'unsath', 'उनसठ'],
  [60, 'sath', 'saath', 'साठ'],
  [61, 'iksath', 'इकसठ'],
  [62, 'basath', 'बासठ'],
  [63, 'tirsath', 'तिरसठ'],
  [64, 'chausath', 'चौंसठ'],
  [65, 'painsath', 'paisath', 'पैंसठ'],
  [66, 'chhiyasath', 'छियासठ'],
  [67, 'sadsath', 'सड़सठ'],
  [68, 'adsath', 'अड़सठ'],
  [69, 'unhattar', 'उनहत्तर'],
  [70, 'sattar', 'सत्तर'],
  [71, 'ikhattar', 'इकहत्तर'],
  [72, 'bahattar', 'बहत्तर'],
  [73, 'tihattar', 'तिहत्तर'],
  [74, 'chauhattar', 'चौहत्तर'],
  [75, 'pachattar', 'pachhattar', 'पचहत्तर'],
  [76, 'chhihattar', 'छिहत्तर'],
  [77, 'satattar', 'सतहत्तर'],
  [78, 'athattar', 'अठहत्तर'],
  [79, 'unyasi', 'उन्यासी'],
  [80, 'assi', 'अस्सी'],
  [85, 'pachasi', 'पचासी'],
  [90, 'nabbe', 'नब्बे'],
  [95, 'panchanve', 'पंचानवे'],
];
const ONES: Record<string, number> = {};
for (const [v, ...spellings] of WORDS) for (const sp of spellings) ONES[sp] = v;

const THOUSAND = new Set([
  'hazar',
  'hazaar',
  'hajar',
  'hajaar',
  'hajar',
  'हज़ार',
  'हजार',
  'thousand',
]);
const LAKH = new Set(['lakh', 'lac', 'lakhs', 'लाख']);
const HUNDRED = new Set(['sau', 'सौ']);

/** Fractions spoken before the multiplier. */
const FRACTION: Record<string, number> = {
  dedh: 1.5,
  डेढ़: 1.5,
  derh: 1.5,
  dhai: 2.5,
  adhai: 2.5,
  ढाई: 2.5,
  sava: 1.25,
  sawa: 1.25,
  सवा: 1.25,
  adha: 0.5,
  aadha: 0.5,
  आधा: 0.5,
};
const SAADHE = new Set(['saadhe', 'sadhe', 'साढ़े']);

const normalise = (s: string): string =>
  s
    .replace(/[०-९]/g, (d) => String(DEVANAGARI.indexOf(d)))
    .replace(/₹/g, ' rs ')
    .replace(/(\d),(?=\d{2,3}\b)/g, '$1')
    .toLowerCase();

const num = (tok: string | undefined): number | undefined => {
  if (!tok) return undefined;
  if (/^\d+(\.\d+)?$/.test(tok)) return Number(tok);
  return ONES[tok];
};

/**
 * Finds amounts written in words: "pachpan hazar", "dedh lakh", "sava lakh", "dhai hazar", "saadhe paintalis hazar",
 * "do lakh pachas hazar". Returns the amounts with the source span.
 */
function spoken(text: string): { rupees: number; span: string; how: ParsedRate['how'] }[] {
  const toks = text.split(/[^\p{L}\p{M}\p{N}.]+/u).filter(Boolean);
  const out: { rupees: number; span: string; how: ParsedRate['how'] }[] = [];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i] as string;
    // [saadhe] N / fraction  + hazar | lakh
    let value: number | undefined;
    let j = i;
    if (SAADHE.has(t)) {
      const n = num(toks[i + 1]);
      if (n !== undefined) {
        value = n + 0.5;
        j = i + 1;
      }
    } else if (FRACTION[t] !== undefined) {
      value = FRACTION[t];
    } else {
      const n = num(t);
      if (n !== undefined && !/^\d+$/.test(t))
        value = n; // plain digits are handled by the digit rules
      else if (
        n !== undefined &&
        /^\d+(\.\d+)?$/.test(t) &&
        (THOUSAND.has(toks[i + 1] ?? '') || LAKH.has(toks[i + 1] ?? ''))
      )
        value = n;
    }
    if (value === undefined) continue;
    const mult = toks[j + 1] ?? '';
    let rupees: number | undefined;
    let end = j + 1;
    if (THOUSAND.has(mult)) rupees = value * 1000;
    else if (LAKH.has(mult)) rupees = value * 100_000;
    else if (HUNDRED.has(mult)) rupees = value * 100;
    if (rupees === undefined) continue;
    // "do lakh pachas hazar": lakh part followed by another "N hazar"
    if (LAKH.has(mult)) {
      const n2 = num(toks[end + 1]);
      if (n2 !== undefined && THOUSAND.has(toks[end + 2] ?? '')) {
        rupees += n2 * 1000;
        end += 2;
      }
    }
    out.push({
      rupees: Math.round(rupees),
      span: toks.slice(i, end + 1).join(' '),
      how: LAKH.has(mult) ? 'LAKH_WORD' : 'SPOKEN',
    });
    i = end;
  }
  return out;
}

const VEHICLE_NO = /\b[a-z]{2}\s?\d{1,2}\s?[a-z]{1,3}\s?\d{3,4}\b/g;
const PHONE = /(?:\+?91[\s-]?)?[6-9]\d{9}\b/g;
const UNIT_AFTER =
  /^\s*(?:ft|feet|foot|fut|kg|kgs|ton|tons|tonne|tonnes|mt|km|kms|kilometer|kilometre|tyre|tyres|wheel|wheeler|%|am|pm|baje|tarikh)\b/;
const NOT_AVAILABLE =
  /\b(?:gaadi|gadi|vehicle|truck|gaari)\s+(?:nahi|nahin|nhi|na)\b|\b(?:nahi|nahin|nhi)\s+(?:hai|he|h)\b|\bkhali\s+nahi|\bnot\s+available\b|^\s*(?:na|n\/a)\s*$|गाड़ी\s*नहीं|नहीं\s*है/;
const MARKER = /\b(?:rate|bhav|bhaav|bhada|bhade|rs|inr|freight|rupees|rupaye|price|final)\b/;
const REMARK_WORDS =
  /\b(?:loading|unloading|toll|detention|extra|advance|union|parking|halting|tarpaulin|tripal|plus|alag|separate)\b/;

const QTY_WORD_AFTER = /^\s*(?:gaadi|gadi|gaari|vehicles?|trucks?|veh|nos?)\b/;
const QTY =
  /\b(\d{1,2}|ek|do|teen|char|paanch|panch)\s*(?:gaadi|gadi|gaari|vehicles?|trucks?|veh|nos?)\b|\bx\s?(\d{1,2})\b/;

/**
 * Reads one message. Numbers next to a unit (32 ft, 20 ton), inside a vehicle number or a phone number, or outside
 * 1,000 to 10,00,000 rupees are not rates.
 */
export function parseRateMessage(raw: string | null | undefined): ParsedMessage {
  const empty: ParsedMessage = {
    notAvailable: false,
    rates: [],
    ambiguous: false,
    qty: null,
    remarks: null,
  };
  if (!raw || !raw.trim()) return empty;
  let text = normalise(raw).replace(VEHICLE_NO, ' ').replace(PHONE, ' ');
  text = text.replace(/\s+/g, ' ').trim();
  if (NOT_AVAILABLE.test(text)) return { ...empty, notAvailable: true };

  const found: ParsedRate[] = [];
  const hasMarker = MARKER.test(text);
  const wordCount = text.split(' ').length;

  // amounts in words (also "45 hazar", "1.5 lakh", "dedh lakh")
  const words = spoken(text);
  for (const w of words)
    found.push({
      rupees: w.rupees,
      span: w.span,
      confidence: hasMarker ? 0.9 : wordCount <= 4 ? 0.85 : 0.75,
      how: w.how,
    });
  // remove what the word rules consumed so "45 hazar" is not read again as the bare number 45
  let rest = text;
  for (const w of words) rest = rest.replace(w.span, ' ');

  // 45k / 45 k / 23.5k / 2.5l
  for (const m of rest.matchAll(/(\d+(?:\.\d+)?)\s*k\b/g)) {
    const rupees = Math.round(Number(m[1]) * 1000);
    found.push({ rupees, span: m[0], confidence: hasMarker ? 0.92 : 0.82, how: 'K' });
  }
  rest = rest.replace(/(\d+(?:\.\d+)?)\s*k\b/g, ' ');

  // plain digits
  for (const m of rest.matchAll(/(?<![\d.])(\d+(?:\.\d+)?)(?![\d.]*\d)/g)) {
    const after = rest.slice((m.index ?? 0) + m[0].length);
    if (UNIT_AFTER.test(after)) continue; // 32 ft, 20 ton, 1200 km
    const n = Number(m[1]);
    if (m[0].includes('.')) {
      // "23.5" in a rate message means 23,500
      if (n >= 5 && n < 1000)
        found.push({
          rupees: Math.round(n * 1000),
          span: m[0],
          confidence: hasMarker ? 0.65 : 0.55,
          how: 'DECIMAL_THOUSANDS',
        });
      continue;
    }
    if (m[1] && m[1].length >= 4 && m[1].length <= 7) {
      found.push({
        rupees: n,
        span: m[0],
        confidence: hasMarker ? 0.95 : wordCount <= 3 ? 0.88 : 0.78,
        how: 'DIGITS',
      });
    } else if (n >= 10 && n < 1000 && hasMarker && !QTY_WORD_AFTER.test(after)) {
      // "rate 45": thousands, flagged low
      found.push({ rupees: n * 1000, span: m[0], confidence: 0.5, how: 'DECIMAL_THOUSANDS' });
    }
  }

  const inRange = found.filter((f) => f.rupees >= MIN_RATE_RUPEES && f.rupees <= MAX_RATE_RUPEES);
  const distinct = new Map<number, ParsedRate>();
  for (const f of inRange) {
    const cur = distinct.get(f.rupees);
    if (!cur || f.confidence > cur.confidence) distinct.set(f.rupees, f);
  }
  const rates = [...distinct.values()].sort((a, b) => b.confidence - a.confidence);

  const q = QTY.exec(text);
  const qtyTok = q?.[1] ?? q?.[2];
  const qty = qtyTok ? (num(qtyTok) ?? null) : null;
  const rm = REMARK_WORDS.exec(text);
  let remarks: string | null = null;
  if (rm) {
    const around = text.slice(Math.max(0, rm.index - 12)).replace(/^[^a-z]+/, '');
    remarks =
      around
        .replace(/^\S*\d\S*\s*/, '')
        .slice(0, 60)
        .trim() || rm[0];
  }
  return {
    notAvailable: false,
    rates,
    ambiguous: rates.length > 1,
    qty: qty !== null && qty >= 1 ? qty : null,
    remarks,
  };
}
