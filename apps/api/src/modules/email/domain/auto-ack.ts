/**
 * Automatic acknowledgement (M18 US-M18-12, D-101). Pure rules: whether an inbound message earns an acknowledgement, and
 * the fixed text. Nothing here reads the database; the service supplies the facts.
 */

export type AckSkipReason =
  | 'GLOBAL_OFF'
  | 'MAILBOX_OFF'
  | 'NOT_INBOUND'
  | 'NOT_NEW_THREAD'
  | 'AUTOMATIC_MAIL'
  | 'NO_REPLY_SENDER'
  | 'INTERNAL_SENDER'
  | 'OWN_MAILBOX'
  | 'SPAM'
  | 'SENDER_NOT_VERIFIED'
  | 'TOO_OLD';

export interface AckFacts {
  globalOn: boolean;
  mailboxOn: boolean;
  inbound: boolean;
  /** The message started a new thread (not a reply in an existing one). */
  newThread: boolean;
  from: string;
  /** The sender is on a company domain (staff), not an external sender. */
  internalSender?: boolean;
  headers: Record<string, string>;
  /** Addresses of every connected mailbox. */
  mailboxAddresses: readonly string[];
  /** Age of the message when it is stored, in milliseconds (old mail from a first or catch-up sync is not acknowledged). */
  ageMs?: number;
}

/** Mail older than this is not acknowledged: it came with a first sync or a catch-up after downtime. */
export const ACK_MAX_AGE_MS = 2 * 3_600_000;

/**
 * The receiving mail server's verdict says the sender address is not genuine (SPF or DMARC failed). An acknowledgement
 * to a forged address would send company mail to a person who never wrote. No verdict header = not judged here.
 */
export function senderFailedChecks(headers: Record<string, string> | undefined): boolean {
  const h = Object.fromEntries(
    Object.entries(headers ?? {}).map(([k, v]) => [k.toLowerCase(), String(v).toLowerCase()]),
  );
  if (/\b(?:dmarc|spf)\s*=\s*(?:fail|softfail|permerror)\b/.test(h['authentication-results'] ?? ''))
    return true;
  return /^\s*(?:fail|softfail)\b/.test(h['received-spf'] ?? '');
}

export type AckDecision = { send: true } | { send: false; reason: AckSkipReason };

const NO_REPLY_SENDER =
  /^(?:mailer-daemon|postmaster|no-?reply|do-?not-?reply|donotreply|bounces?|noreply)(?:[+._-][^@]*)?@/i;

/** Headers that mark automatic mail (RFC 3834 and list headers). Keys are matched case-insensitively. */
export function hasAutomaticHeaders(headers: Record<string, string> | undefined): boolean {
  const h = Object.fromEntries(
    Object.entries(headers ?? {}).map(([k, v]) => [
      k.toLowerCase(),
      String(v).trim().toLowerCase(),
    ]),
  );
  const auto = h['auto-submitted'];
  if (auto !== undefined && auto !== '' && auto !== 'no') return true;
  if (['bulk', 'list', 'junk'].includes(h['precedence'] ?? '')) return true;
  return ['list-id', 'list-unsubscribe', 'x-auto-response-suppress', 'x-autoreply'].some(
    (k) => k in h,
  );
}

export function isSpamHeader(headers: Record<string, string> | undefined): boolean {
  const h = Object.fromEntries(
    Object.entries(headers ?? {}).map(([k, v]) => [
      k.toLowerCase(),
      String(v).trim().toLowerCase(),
    ]),
  );
  return h['x-spam-flag'] === 'yes' || (h['x-spam-status'] ?? '').startsWith('yes');
}

export function ackDecision(f: AckFacts): AckDecision {
  if (!f.globalOn) return { send: false, reason: 'GLOBAL_OFF' };
  if (!f.mailboxOn) return { send: false, reason: 'MAILBOX_OFF' };
  if (!f.inbound) return { send: false, reason: 'NOT_INBOUND' };
  if (!f.newThread) return { send: false, reason: 'NOT_NEW_THREAD' };
  if (hasAutomaticHeaders(f.headers)) return { send: false, reason: 'AUTOMATIC_MAIL' };
  if (isSpamHeader(f.headers)) return { send: false, reason: 'SPAM' };
  if (senderFailedChecks(f.headers)) return { send: false, reason: 'SENDER_NOT_VERIFIED' };
  if ((f.ageMs ?? 0) > ACK_MAX_AGE_MS) return { send: false, reason: 'TOO_OLD' };
  if (f.internalSender) return { send: false, reason: 'INTERNAL_SENDER' };
  const from = f.from.trim().toLowerCase();
  if (NO_REPLY_SENDER.test(from)) return { send: false, reason: 'NO_REPLY_SENDER' };
  if (f.mailboxAddresses.some((a) => a.trim().toLowerCase() === from))
    return { send: false, reason: 'OWN_MAILBOX' };
  return { send: true };
}

export type AckLanguage = 'EN' | 'HI';

/**
 * Fixed template, English and Hindi. It carries the mailbox display name only: no rates, no names of people, no
 * confidential data, and nothing the sender wrote (the sender's subject is not quoted, so the acknowledgement cannot be
 * used to deliver somebody else's text from a company mailbox). The mail is threaded to the original by its headers.
 */
export function ackText(
  lang: AckLanguage,
  p: { displayName: string | null },
): { subject: string; text: string } {
  const team = p.displayName?.trim() || 'ATOL';
  if (lang === 'HI')
    return {
      subject: 'आपका ईमेल हमें मिल गया है',
      text: [
        'नमस्कार,',
        '',
        'आपका ईमेल हमें मिल गया है। हमारी टीम जल्द ही आपसे संपर्क करेगी।',
        '',
        'यह एक स्वचालित पावती है। अपनी बात जोड़ने के लिए अपने मूल ईमेल पर ही उत्तर दें।',
        '',
        'धन्यवाद,',
        team,
      ].join('\n'),
    };
  return {
    subject: 'We have received your email',
    text: [
      'Hello,',
      '',
      'We have received your email. Our team will get back to you shortly.',
      '',
      'This is an automatic acknowledgement. To add anything, please reply to your original email.',
      '',
      'Thank you,',
      team,
    ].join('\n'),
  };
}
