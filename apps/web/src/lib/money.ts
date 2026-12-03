import { formatIndianNumber, formatInr } from '@atol/shared';

/** Compact rupees for axes and tiles: ₹1.25 L, ₹3.4 Cr; Hindi uses the lakh / crore words from the locale (design 03 s7.2). */
export function compactInr(paise: number, t: (k: string) => string): string {
  const r = paise / 100;
  const trim = (n: number) => String(Math.round(n * 100) / 100);
  const sign = r < 0 ? '-' : '';
  const a = Math.abs(r);
  if (a >= 1e7) return `${sign}\u20B9${trim(a / 1e7)} ${t('rates.unit.crore')}`;
  if (a >= 1e5) return `${sign}\u20B9${trim(a / 1e5)} ${t('rates.unit.lakh')}`;
  return `${sign}\u20B9${formatIndianNumber(Math.round(a))}`;
}

/** Full Indian-format rupees for tooltips and tables. */
export const fullInr = (paise: number, showPaise = false) => formatInr(paise, { showPaise });
