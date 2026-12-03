const DEVANAGARI = '०१२३४५६७८९';

/**
 * A bare rate in a reply ("15000", "₹ 15,000/-", "Rs.15000"). Only a message that is nothing but the number qualifies:
 * anything wordier ("32 ft Mumbai Delhi 45000") is left for the inbox / AI suggestion, never submitted automatically.
 * Returns rupees (whole), 4 to 7 digits.
 */
export function parseBareRate(text: string | null | undefined): { rupees: number } | null {
  if (!text) return null;
  const ascii = text.replace(/[०-९]/g, (d) => String(DEVANAGARI.indexOf(d)));
  const m = /^\s*(?:₹|rs\.?|inr)?\s*([0-9][0-9,]*)\s*(?:\/-|\/=|only)?\s*$/i.exec(ascii);
  if (!m) return null;
  const digits = (m[1] as string).replace(/,/g, '');
  if (digits.length < 4 || digits.length > 7) return null;
  return { rupees: Number(digits) };
}
