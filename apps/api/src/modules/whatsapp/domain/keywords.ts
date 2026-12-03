/** Opt-out / opt-in keywords (doc 05 section 1.7). Whole-message match only, so "do not stop the truck" never opts anyone out. */
const OUT = new Set([
  'stop',
  'stop all',
  'unsubscribe',
  'opt out',
  'optout',
  'cancel subscription',
  'रोकें',
  'रोको',
  'रोक दो',
  'रोक दें',
  'स्टॉप',
  'बंद करें',
  'बंद करो',
  'सदस्यता रद्द करें',
]);
const IN = new Set(['start', 'unstop', 'subscribe', 'opt in', 'optin', 'शुरू', 'शुरू करें', 'स्टार्ट']);

export type ConsentKeyword = 'OPT_OUT' | 'OPT_IN';

const normalise = (text: string): string =>
  text
    .normalize('NFC')
    .toLowerCase()
    .replace(/[\s\u200b-\u200d]+/g, ' ')
    .replace(/[.,!?।'"“”‘’*_~`-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export function detectConsentKeyword(text: string | null | undefined): ConsentKeyword | null {
  if (!text) return null;
  const n = normalise(text);
  if (!n) return null;
  if (OUT.has(n)) return 'OPT_OUT';
  if (IN.has(n)) return 'OPT_IN';
  return null;
}

/** "NA" / "N/A" / "not available" reply to a deadline reminder (WA-03): the vendor declines the requirement. */
const DECLINE = new Set(['na', 'n a', 'n/a', 'not available', 'नहीं है', 'उपलब्ध नहीं', 'गाड़ी नहीं है']);
export const isDeclineReply = (text: string | null | undefined): boolean =>
  !!text && DECLINE.has(normalise(text));
