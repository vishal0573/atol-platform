/**
 * Vendor star rating (client meeting, point B): how many of the requirements sent to a broker / lorry owner they
 * actually filled. 100 sent and 90 supplied is a 5-star vendor.
 */

/** Fewer placements sent than this and the vendor is "not rated yet". */
export const RATING_MIN_SENT = 5;
/** Look-back window for "sent" and "supplied", in days. */
export const RATING_WINDOW_DAYS = 180;

export interface VendorRating {
  stars: 1 | 2 | 3 | 4 | 5;
  sent: number;
  supplied: number;
  /** supplied / sent, percent with one decimal. */
  fillPct: number;
}

export function starsFromFill(sent: number, supplied: number): 1 | 2 | 3 | 4 | 5 | null {
  if (sent < RATING_MIN_SENT) return null;
  const fill = Math.min(supplied, sent) / sent;
  if (fill >= 0.9) return 5;
  if (fill >= 0.75) return 4;
  if (fill >= 0.5) return 3;
  if (fill >= 0.25) return 2;
  return 1;
}

/** The `rating` block of a vendor response; `null` when there are too few sent requirements. */
export function ratingOf(sent: number, supplied: number): VendorRating | null {
  const stars = starsFromFill(sent, supplied);
  if (stars === null) return null;
  const capped = Math.min(supplied, sent);
  return { stars, sent, supplied: capped, fillPct: Math.round((capped / sent) * 1000) / 10 };
}
