/**
 * Indian vehicle registration numbers (doc 03 section 4): upper-case, spaces and hyphens stripped,
 * `^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{4}$`; Bharat series (22BH1234AA) is accepted too.
 */
const STANDARD = /^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{4}$/;
const BH_SERIES = /^[0-9]{2}BH[0-9]{4}[A-Z]{1,2}$/;

export function normalizeRegNo(input: string): string {
  return input.replace(/[\s-]+/g, '').toUpperCase();
}

export function isValidRegNo(normalized: string): boolean {
  return STANDARD.test(normalized) || BH_SERIES.test(normalized);
}
