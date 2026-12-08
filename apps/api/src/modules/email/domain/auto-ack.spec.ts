import { ackDecision, ackText, AckFacts, hasAutomaticHeaders } from './auto-ack';

const base: AckFacts = {
  globalOn: true,
  mailboxOn: true,
  inbound: true,
  newThread: true,
  from: 'Buyer@Client.example',
  headers: {},
  mailboxAddresses: ['sales@atol.local', 'ops@atol.local'],
};
const reason = (o: Partial<AckFacts>) => {
  const d = ackDecision({ ...base, ...o });
  return d.send ? 'SEND' : d.reason;
};

describe('acknowledgement rule', () => {
  it('sends for a new thread from an outside sender when both switches are on', () => {
    expect(reason({})).toBe('SEND');
  });
  it('needs both switches', () => {
    expect(reason({ globalOn: false })).toBe('GLOBAL_OFF');
    expect(reason({ mailboxOn: false })).toBe('MAILBOX_OFF');
  });
  it('never for a reply, or outbound mail', () => {
    expect(reason({ newThread: false })).toBe('NOT_NEW_THREAD');
    expect(reason({ inbound: false })).toBe('NOT_INBOUND');
  });
  it.each([
    [{ 'Auto-Submitted': 'auto-replied' }],
    [{ 'auto-submitted': 'auto-generated' }],
    [{ Precedence: 'bulk' }],
    [{ precedence: 'List' }],
    [{ precedence: 'junk' }],
    [{ 'List-Id': '<x.example>' }],
    [{ 'List-Unsubscribe': '<mailto:u@x>' }],
    [{ 'X-Auto-Response-Suppress': 'All' }],
    [{ 'X-Autoreply': 'yes' }],
  ])('never for automatic mail %j', (headers) => {
    expect(reason({ headers })).toBe('AUTOMATIC_MAIL');
  });
  it('Auto-Submitted: no is a person', () => {
    expect(hasAutomaticHeaders({ 'Auto-Submitted': 'no' })).toBe(false);
    expect(reason({ headers: { 'Auto-Submitted': 'no', Precedence: 'first-class' } })).toBe('SEND');
  });
  it.each([
    'no-reply@x.example',
    'NoReply@x.example',
    'mailer-daemon@x.example',
    'postmaster@x.example',
    'do-not-reply@x.example',
  ])('never to %s', (from) => expect(reason({ from })).toBe('NO_REPLY_SENDER'));
  it('never to a connected mailbox address', () => {
    expect(reason({ from: 'OPS@atol.local' })).toBe('OWN_MAILBOX');
  });
  it('never for a staff sender', () => {
    expect(reason({ internalSender: true })).toBe('INTERNAL_SENDER');
  });
  it('never for spam', () => {
    expect(reason({ headers: { 'X-Spam-Flag': 'YES' } })).toBe('SPAM');
    expect(reason({ headers: { 'X-Spam-Status': 'Yes, score=9' } })).toBe('SPAM');
  });
});

describe('sender checks and age (review of D-101)', () => {
  it('skips a sender whose address failed SPF or DMARC at the receiving server', () => {
    const ar = (v: string) => reason({ headers: { 'Authentication-Results': v } });
    expect(ar('mx.example; spf=pass smtp.mailfrom=a@b.example; dmarc=pass')).toBe('SEND');
    expect(ar('mx.example; spf=fail smtp.mailfrom=a@b.example')).toBe('SENDER_NOT_VERIFIED');
    expect(ar('mx.example; spf=pass; dkim=pass; dmarc=fail (p=reject)')).toBe(
      'SENDER_NOT_VERIFIED',
    );
    expect(reason({ headers: { 'Received-SPF': 'SoftFail (domain of transitioning)' } })).toBe(
      'SENDER_NOT_VERIFIED',
    );
    expect(reason({ headers: { 'Received-SPF': 'pass (sender is authorised)' } })).toBe('SEND');
  });

  it('skips old mail from a first or catch-up sync', () => {
    expect(reason({ ageMs: 5 * 60_000 })).toBe('SEND');
    expect(reason({ ageMs: 3 * 3_600_000 })).toBe('TOO_OLD');
  });

  it('sees list headers the way the parser hands them over', () => {
    expect(reason({ headers: { 'list-unsubscribe': '1' } })).toBe('AUTOMATIC_MAIL');
    expect(reason({ headers: { 'list-id': '1' } })).toBe('AUTOMATIC_MAIL');
  });
});

describe('acknowledgement text', () => {
  it('English and Hindi carry the display name and nothing the sender wrote', () => {
    const en = ackText('EN', { displayName: 'ATOL Sales' });
    expect(en.text).toContain('ATOL Sales');
    expect(en.subject).toBe('We have received your email');
    const hi = ackText('HI', { displayName: null });
    expect(hi.text).toContain('ATOL');
    expect(hi.text).toContain('स्वचालित पावती');
  });
  it('has no rate wording or digits of money', () => {
    for (const l of ['EN', 'HI'] as const) {
      const t = ackText(l, { displayName: 'ATOL' }).text;
      expect(t).not.toMatch(/₹|rs\.?\s?\d|rate|margin|दर/i);
    }
  });
});
