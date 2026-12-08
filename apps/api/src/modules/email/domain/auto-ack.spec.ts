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

describe('acknowledgement text', () => {
  it('English and Hindi carry only the display name and the subject', () => {
    const en = ackText('EN', { displayName: 'ATOL Sales', subject: 'Need 2 trucks\r\nBcc: x' });
    expect(en.text).toContain('ATOL Sales');
    expect(en.text).toContain('Need 2 trucks Bcc: x');
    expect(en.subject).toBe('Received: Need 2 trucks Bcc: x');
    const hi = ackText('HI', { displayName: null, subject: 'ट्रक' });
    expect(hi.text).toContain('ट्रक');
    expect(hi.text).toContain('ATOL');
    expect(hi.subject.startsWith('पावती:')).toBe(true);
  });
  it('has no rate wording or digits of money', () => {
    for (const l of ['EN', 'HI'] as const) {
      const t = ackText(l, { displayName: 'ATOL', subject: 'x' }).text;
      expect(t).not.toMatch(/₹|rs\.?\s?\d|rate|margin|दर/i);
    }
  });
});
