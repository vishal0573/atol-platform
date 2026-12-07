import { randomInt } from 'node:crypto';

// No look-alike characters (0/O, 1/l/I) so the password can be read out over the phone.
const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGIT = '23456789';
const ALL = LOWER + UPPER + DIGIT;

/**
 * One-time temporary password for an administrator reset (D-86 item 5): 14 characters from the CSPRNG (`crypto.randomInt`,
 * uniform), always meeting the password policy (10 or more, lower + upper + digit). Never log or store the result.
 */
export function generateTempPassword(length = 14): string {
  const pick = (set: string) => set[randomInt(set.length)];
  const chars = [pick(LOWER), pick(UPPER), pick(DIGIT)];
  while (chars.length < length) chars.push(pick(ALL));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}
