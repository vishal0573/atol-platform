import { createHash } from 'node:crypto';
import { findPhoneNumbersInText } from 'libphonenumber-js';
import { isValidGSTIN } from 'gstin-utils';

/**
 * PII masker (docs/design/06 section 0.2, ADR-006 step 4). Runs on every text before it leaves the platform. Tokens are
 * stable within one masker (`<PHONE_1>` is always the same number); the token map stays in memory and is only used to
 * restore tokens in model output for display (`unmask`). Detection uses libphonenumber-js for phone numbers and
 * gstin-utils for GSTIN checksums; the other patterns are the formats fixed by Indian authorities (PAN, IFSC, Aadhaar,
 * vehicle plates) and generic email / UPI shapes.
 */
export type PiiKind =
  'PHONE' | 'EMAIL' | 'GSTIN' | 'PAN' | 'ID' | 'BANK' | 'VEH' | 'PERSON' | 'SECRET' | 'DOMAIN';

export interface MaskOptions {
  /** Names of people known to appear (sender, client contact, staff). Matched case-insensitively as whole words. */
  names?: readonly string[];
  /** Keep vehicle registration numbers (features that need them for the operation, doc 06 features 4 and 7). */
  keepVehicles?: boolean;
}

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const UPI_RE =
  /\b[A-Za-z0-9._-]{2,}@(?:ok[a-z]+|ybl|ibl|axl|paytm|upi|apl|sbi|hdfcbank|icici|axisbank)\b/gi;
const GSTIN_RE = /\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/g;
const PAN_RE = /\b[A-Z]{5}\d{4}[A-Z]\b/g;
const IFSC_RE = /\b[A-Z]{4}0[A-Z0-9]{6}\b/g;
const AADHAAR_RE = /\b\d{4}[ -]?\d{4}[ -]?\d{4}\b/g;
const ACCOUNT_RE = /\b(?:a\/c|acc(?:oun)?t)(?:\s*(?:no|number|#))?\.?\s*[:-]?\s*(\d{9,18})\b/gi;
const VEHICLE_RE =
  /\b(?:[A-Z]{2}[ -]?\d{1,2}[ -]?[A-Z]{1,3}[ -]?\d{4}|\d{2}[ -]?BH[ -]?\d{4}[ -]?[A-Z]{1,2})\b/g;
const SECRET_RE = /\b(?:otp|password|passcode|pin|token)\s*(?:is|:|=)?\s*[A-Za-z0-9@#$!._-]{4,}/gi;
const DL_RE = /\b[A-Z]{2}[ -]?\d{2}[ -]?(?:19|20)\d{2}\d{7}\b/g;
/** "Dear Rakesh Shah," / "Hi Rakesh," / "Regards,\nRakesh Shah" / "Thanks, Rakesh". */
const SALUTATION_RE =
  /\b(?:dear|hi|hello|namaste|regards|thanks|thank you|best|sincerely)[,:]?\s+(?:mr\.?|mrs\.?|ms\.?|shri|sri|smt\.?)?\s*((?:\p{Lu}[\p{L}.'-]+)(?:\s+\p{Lu}[\p{L}.'-]+){0,2})/giu;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export class PiiMasker {
  private readonly forward = new Map<string, string>();
  private readonly reverse = new Map<string, string>();
  private readonly counters = new Map<PiiKind, number>();
  readonly counts: Partial<Record<PiiKind, number>> = {};

  constructor(private readonly opts: MaskOptions = {}) {}

  private token(kind: PiiKind, original: string): string {
    const key = `${kind}:${original.toLowerCase()}`;
    const known = this.forward.get(key);
    if (known) return known;
    const n = (this.counters.get(kind) ?? 0) + 1;
    this.counters.set(kind, n);
    const tok = `<${kind}_${n}>`;
    this.forward.set(key, tok);
    this.reverse.set(tok, original);
    this.counts[kind] = n;
    return tok;
  }

  /** Masks every personal detail in `text`. Idempotent: already masked tokens are left alone. */
  mask(text: string): string {
    let out = text;
    // order matters: secrets first (their value may look like anything), then the structured identifiers, phones last
    out = out.replace(SECRET_RE, () => '<SECRET>');
    out = out.replace(UPI_RE, (m) => this.token('BANK', m));
    out = out.replace(EMAIL_RE, (m) => this.token('EMAIL', m));
    out = out.replace(GSTIN_RE, (m) => (isValidGSTIN(m) ? this.token('GSTIN', m) : m));
    out = out.replace(PAN_RE, (m) => this.token('PAN', m));
    out = out.replace(IFSC_RE, (m) => this.token('BANK', m));
    out = out.replace(ACCOUNT_RE, (m, digits: string) =>
      m.replace(digits, this.token('BANK', digits)),
    );
    out = out.replace(DL_RE, (m) => this.token('ID', m));
    if (!this.opts.keepVehicles) out = out.replace(VEHICLE_RE, (m) => this.token('VEH', m));
    out = out.replace(AADHAAR_RE, (m) =>
      /^\d{4}[ -]?\d{4}[ -]?\d{4}$/.test(m) ? this.token('ID', m) : m,
    );
    out = this.maskPhones(out);
    out = this.maskNames(out);
    return out;
  }

  /** A sender's domain as a stable token for classification (the domain alone identifies no person). */
  domainToken(domain: string): string {
    return this.token('DOMAIN', domain);
  }

  private maskPhones(text: string): string {
    const found = findPhoneNumbersInText(text, 'IN');
    if (!found.length) return text;
    let out = '';
    let at = 0;
    for (const f of found) {
      out += text.slice(at, f.startsAt) + this.token('PHONE', f.number.number);
      at = f.endsAt;
    }
    return out + text.slice(at);
  }

  private maskNames(text: string): string {
    let out = text;
    for (const raw of this.opts.names ?? []) {
      const name = raw.trim();
      if (name.length < 2) continue;
      const re = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(name)}(?![\\p{L}\\p{N}])`, 'giu');
      out = out.replace(re, () => this.token('PERSON', name));
    }
    out = out.replace(SALUTATION_RE, (all, name: string) => {
      if (/^</.test(name)) return all;
      return all.replace(name, this.token('PERSON', name));
    });
    return out;
  }

  /** Restores tokens in model output for display on the server (never sent back to the model). */
  unmask(text: string): string {
    return text.replace(/<([A-Z]+)_(\d+)>/g, (tok) => this.reverse.get(tok) ?? tok);
  }

  /** Tokens the masker handed out (used to check that a model did not drop or invent tokens). */
  tokens(): string[] {
    return [...this.reverse.keys()];
  }
}

/** True when `text` still contains something that looks like a phone, email, GSTIN or PAN (leak check). */
export function containsPii(text: string): boolean {
  if ((text.match(EMAIL_RE) ?? []).length) return true;
  if (findPhoneNumbersInText(text, 'IN').length) return true;
  if ((text.match(GSTIN_RE) ?? []).some((m) => isValidGSTIN(m))) return true;
  return (text.match(PAN_RE) ?? []).length > 0;
}

/** SHA-256 of the masked prompt: the only prompt trace stored (no raw prompts or responses, ADR-006). */
export const hashPrompt = (system: string, messages: readonly { content: string }[]): string =>
  createHash('sha256')
    .update(system)
    .update('\n--\n')
    .update(messages.map((m) => m.content).join('\n--\n'))
    .digest('hex');
