import {
  generateKeyPairSync,
  publicEncrypt,
  randomBytes,
  createCipheriv,
  createDecipheriv,
  constants,
} from 'node:crypto';
import {
  COST_CATEGORIES,
  costPaiseFor,
  crossedBudgetLevels,
  DEFAULT_RATE_CARD_PAISE,
  normaliseCategory,
  totalsOf,
} from './cost';
import {
  decryptFlowRequest,
  encryptFlowResponse,
  FlowCryptoError,
  isEncryptedFlowRequest,
} from './flows-crypto';
import { detectConsentKeyword, isDeclineReply } from './keywords';
import { waE164 } from './webhook-payload';
import { parseBareRate } from './rate-reply';
import { computeSignature, verifySignature } from './signature';
import {
  buildComponents,
  bodyVariables,
  renderBody,
  resolveTemplateCode,
  TemplateVariableError,
  toMetaSubmission,
} from './template-render';
import { extractEvents } from './webhook-payload';
import { decideReply, windowState, WINDOW_MS } from './window';
import { advances } from '../status.handler';

describe('webhook signature (X-Hub-Signature-256)', () => {
  const secret = 'app-secret';
  const body = Buffer.from('{"entry":[]}');
  it('accepts the HMAC of the exact raw bytes', () => {
    expect(verifySignature(body, computeSignature(body, secret), secret)).toBe(true);
  });
  it('rejects a changed body, a wrong secret, a bad prefix and missing parts', () => {
    const sig = computeSignature(body, secret);
    expect(verifySignature(Buffer.from('{"entry":[ ]}'), sig, secret)).toBe(false);
    expect(verifySignature(body, sig, 'other')).toBe(false);
    expect(verifySignature(body, sig.replace('sha256=', 'sha1='), secret)).toBe(false);
    expect(verifySignature(body, sig.slice(0, -2), secret)).toBe(false); // length mismatch must not throw
    expect(verifySignature(body, undefined, secret)).toBe(false);
    expect(verifySignature(body, sig, undefined)).toBe(false);
    expect(verifySignature(undefined, sig, secret)).toBe(false);
  });
});

describe('WhatsApp Flows encryption', () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

  /** What Meta does: wrap a fresh AES key with the public key, encrypt the payload with AES-GCM. */
  function metaEncrypt(payload: unknown) {
    const aesKey = randomBytes(16);
    const iv = randomBytes(16);
    const cipher = createCipheriv('aes-128-gcm', aesKey, iv);
    const data = Buffer.concat([
      cipher.update(JSON.stringify(payload), 'utf8'),
      cipher.final(),
      cipher.getAuthTag(),
    ]);
    return {
      aesKey,
      iv,
      body: {
        encrypted_flow_data: data.toString('base64'),
        encrypted_aes_key: publicEncrypt(
          { key: publicKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
          aesKey,
        ).toString('base64'),
        initial_vector: iv.toString('base64'),
      },
    };
  }

  it('round-trips: decrypts the request and the response decrypts with the flipped IV', () => {
    const req = { action: 'ping', version: '3.0' };
    const sent = metaEncrypt(req);
    expect(isEncryptedFlowRequest(sent.body)).toBe(true);
    const dec = decryptFlowRequest(sent.body, pem);
    expect(dec.payload).toEqual(req);

    const encrypted = encryptFlowResponse({ data: { status: 'active' } }, dec.aesKey, dec.iv);
    const raw = Buffer.from(encrypted, 'base64');
    const flipped = Buffer.from(sent.iv.map((b) => ~b & 0xff));
    const d = createDecipheriv('aes-128-gcm', sent.aesKey, flipped);
    d.setAuthTag(raw.subarray(raw.length - 16));
    const clear = Buffer.concat([d.update(raw.subarray(0, raw.length - 16)), d.final()]).toString(
      'utf8',
    );
    expect(JSON.parse(clear)).toEqual({ data: { status: 'active' } });
  });

  it('fails closed on a tampered payload, a wrong key and garbage', () => {
    const sent = metaEncrypt({ action: 'INIT' });
    const tampered = {
      ...sent.body,
      encrypted_flow_data: Buffer.from(
        Buffer.from(sent.body.encrypted_flow_data, 'base64').map((b, i) => (i === 0 ? b ^ 1 : b)),
      ).toString('base64'),
    };
    expect(() => decryptFlowRequest(tampered, pem)).toThrow(FlowCryptoError);
    const other = generateKeyPairSync('rsa', { modulusLength: 2048 })
      .privateKey.export({ type: 'pkcs8', format: 'pem' })
      .toString();
    expect(() => decryptFlowRequest(sent.body, other)).toThrow(FlowCryptoError);
    expect(() =>
      decryptFlowRequest(
        { encrypted_flow_data: 'x', encrypted_aes_key: 'y', initial_vector: 'z' },
        pem,
      ),
    ).toThrow(FlowCryptoError);
    expect(isEncryptedFlowRequest({ foo: 1 })).toBe(false);
  });
});

describe('24-hour window decision', () => {
  const now = new Date('2026-12-03T10:00:00Z');
  const ago = (h: number) => new Date(now.getTime() - h * 3_600_000);
  it('computes the window and its expiry', () => {
    expect(windowState(ago(3), now)).toMatchObject({
      open: true,
      remainingMs: WINDOW_MS - 3 * 3_600_000,
    });
    expect(windowState(ago(24), now).open).toBe(false);
    expect(windowState(ago(23.99), now).open).toBe(true);
    expect(windowState(null, now)).toEqual({ open: false, expiresAt: null, remainingMs: 0 });
  });
  it('free text only inside the window, templates always', () => {
    expect(decideReply({ lastInboundAt: ago(3), now, text: 'hi' })).toEqual({
      mode: 'SESSION_TEXT',
    });
    expect(decideReply({ lastInboundAt: ago(30), now, text: 'hi' })).toEqual({
      mode: 'REJECT',
      reason: 'WA_WINDOW_CLOSED',
    });
    expect(decideReply({ lastInboundAt: null, now, text: 'hi' })).toEqual({
      mode: 'REJECT',
      reason: 'WA_WINDOW_CLOSED',
    });
    expect(
      decideReply({ lastInboundAt: ago(30), now, template: 'quote_received_confirmation' }),
    ).toEqual({ mode: 'TEMPLATE' });
    expect(decideReply({ lastInboundAt: ago(1), now, text: 'x'.repeat(4097) })).toEqual({
      mode: 'REJECT',
      reason: 'TOO_LONG',
    });
    expect(decideReply({ lastInboundAt: ago(1), now })).toEqual({
      mode: 'REJECT',
      reason: 'EMPTY',
    });
    expect(decideReply({ lastInboundAt: ago(1), now, text: 'a', template: 'b' })).toEqual({
      mode: 'REJECT',
      reason: 'AMBIGUOUS',
    });
  });
});

describe('consent keywords (English and Hindi)', () => {
  it.each(['STOP', 'stop', ' Stop. ', 'Unsubscribe', 'opt out', 'रोकें', 'रोको', 'बंद करें', 'स्टॉप'])(
    'opt-out: %s',
    (t) => {
      expect(detectConsentKeyword(t)).toBe('OPT_OUT');
    },
  );
  it.each(['START', 'शुरू', 'शुरू करें'])('opt-in: %s', (t) => {
    expect(detectConsentKeyword(t)).toBe('OPT_IN');
  });
  it.each(['please do not stop the truck', 'रोकें नहीं गाड़ी चलने दो', '15000', '', 'stopping'])(
    'ordinary text is not a keyword: %s',
    (t) => {
      expect(detectConsentKeyword(t)).toBeNull();
    },
  );
  it('decline reply', () => {
    expect(isDeclineReply('NA')).toBe(true);
    expect(isDeclineReply('n/a')).toBe(true);
    expect(isDeclineReply('na bhai rate nahi')).toBe(false);
  });
});

describe('bare rate reply', () => {
  it.each([
    ['15000', 15000],
    ['₹ 15,000/-', 15000],
    ['Rs.15000', 15000],
    ['१५०००', 15000],
    ['  1,25,000 ', 125000],
  ])('%s', (t, rupees) => expect(parseBareRate(t)).toEqual({ rupees }));
  it.each([
    '32 ft Mumbai Delhi 45000',
    '999',
    '12345678',
    'rate 45000',
    '15000 loading extra',
    '',
    '12 34',
  ])('not a bare rate: %s', (t) => {
    expect(parseBareRate(t)).toBeNull();
  });
});

describe('message cost', () => {
  it('prices a delivered message by category and rounds to paise', () => {
    expect(costPaiseFor('utility', true, DEFAULT_RATE_CARD_PAISE)).toBe(12);
    expect(costPaiseFor('marketing', true, DEFAULT_RATE_CARD_PAISE)).toBe(86);
    expect(costPaiseFor('service', true, DEFAULT_RATE_CARD_PAISE)).toBe(0);
    expect(costPaiseFor('utility', false, DEFAULT_RATE_CARD_PAISE)).toBe(0);
    expect(costPaiseFor(null, true, DEFAULT_RATE_CARD_PAISE)).toBe(0);
  });
  it('maps Meta categories', () => {
    expect(normaliseCategory('UTILITY')).toBe('utility');
    expect(normaliseCategory('authentication_international')).toBe('authentication');
    expect(normaliseCategory('referral_conversion')).toBe('service');
    expect(normaliseCategory(undefined)).toBeNull();
    expect(COST_CATEGORIES).toContain(normaliseCategory('marketing'));
  });
  it('aggregates with GST separate and detects budget levels', () => {
    const t = totalsOf(
      [
        { messages: 10, billable: 8, costPaise: 1000 },
        { messages: 5, billable: 5, costPaise: 500 },
      ],
      18,
    );
    expect(t).toEqual({
      messages: 15,
      billable: 13,
      costPaise: 1500,
      gstPaise: 270,
      totalWithGstPaise: 1770,
    });
    expect(crossedBudgetLevels(79, 100)).toEqual([]);
    expect(crossedBudgetLevels(80, 100)).toEqual([80]);
    expect(crossedBudgetLevels(100, 100)).toEqual([80, 100]);
    expect(crossedBudgetLevels(500, 0)).toEqual([]);
  });
});

describe('delivery status ordering', () => {
  it('never moves backwards', () => {
    expect(advances('SENT', 'DELIVERED')).toBe(true);
    expect(advances('DELIVERED', 'READ')).toBe(true);
    expect(advances('READ', 'DELIVERED')).toBe(false);
    expect(advances('DELIVERED', 'SENT')).toBe(false);
    expect(advances('SENT', 'SENT')).toBe(false);
    expect(advances('QUEUED', 'SENT')).toBe(true);
    expect(advances('SENT', 'FAILED')).toBe(true);
    expect(advances('DELIVERED', 'FAILED')).toBe(false);
  });
});

describe('webhook payload', () => {
  const body = {
    entry: [
      {
        id: 'waba',
        time: 1700000000,
        changes: [
          {
            field: 'messages',
            value: {
              metadata: { phone_number_id: 'pn1' },
              contacts: [{ wa_id: '919812345678', profile: { name: 'Ramesh' } }],
              messages: [
                { id: 'wamid.A', from: '919812345678', type: 'text', text: { body: 'hi' } },
              ],
              statuses: [
                { id: 'wamid.B', status: 'delivered' },
                { id: 'wamid.B', status: 'read' },
              ],
            },
          },
          {
            field: 'message_template_status_update',
            value: { event: 'APPROVED', message_template_id: 7 },
          },
          {
            field: 'phone_number_quality_update',
            value: { display_phone_number: '9198', event: 'FLAGGED' },
          },
        ],
      },
    ],
  };
  it('splits into individually deduplicated events', () => {
    const ev = extractEvents(body);
    expect(ev.map((e) => e.eventId)).toEqual([
      'msg:wamid.A',
      'st:wamid.B:delivered',
      'st:wamid.B:read',
      'tpl:7:APPROVED:1700000000',
      'ql:9198:FLAGGED:1700000000',
    ]);
    expect(ev[0]).toMatchObject({ kind: 'message', phoneNumberId: 'pn1' });
  });
  it('ignores garbage', () => {
    expect(extractEvents(null)).toEqual([]);
    expect(extractEvents({ entry: 'x' })).toEqual([]);
  });
});

describe('template rendering', () => {
  const t = {
    code: 'requirement_posted',
    language: 'EN' as const,
    category: 'UTILITY',
    body: 'ATOL {{req_no}}\nRoute: {{route}} x {{qty}} {{route}}',
    variables: ['req_no', 'route', 'qty'],
    waTemplateName: 'atol_requirement_posted_en',
    buttons: [
      { type: 'FLOW', text: 'Quote now', variable: 'flow_token' },
      { type: 'URL', text: 'Open', variable: 'token' },
      { type: 'CALL', text: 'Call' },
    ],
  };
  it('extracts variables once, in order', () => {
    expect(bodyVariables(t.body)).toEqual(['req_no', 'route', 'qty']);
    expect(resolveTemplateCode('requirement_new')).toBe('requirement_posted');
    expect(resolveTemplateCode('task_assigned')).toBe('task_assigned');
  });
  it('builds Cloud API components, with aliases and button parameters', () => {
    const c = buildComponents(t, {
      number: 'PL-1',
      vars: { route: 'A\nto B', qty: 2, flow_token: 'tok', token: 'u1' },
    }) as any[];
    expect(c[0]).toEqual({
      type: 'body',
      parameters: [
        { type: 'text', text: 'PL-1' },
        { type: 'text', text: 'A to B' },
        { type: 'text', text: '2' },
      ],
    });
    expect(c[1]).toMatchObject({
      sub_type: 'flow',
      index: '0',
      parameters: [{ type: 'action', action: { flow_token: 'tok' } }],
    });
    expect(c[2]).toMatchObject({
      sub_type: 'url',
      index: '1',
      parameters: [{ type: 'text', text: 'u1' }],
    });
  });
  it('blocks the send when a value is missing', () => {
    expect(() => buildComponents(t, { number: 'PL-1', vars: { route: 'x' } })).toThrow(
      TemplateVariableError,
    );
  });
  it('renders a preview and a positional Meta submission', () => {
    expect(renderBody(t.body, { vars: { req_no: 'P' } })).toContain('ATOL P');
    const sub = toMetaSubmission(t) as any;
    expect(sub).toMatchObject({
      name: 'atol_requirement_posted_en',
      language: 'en',
      category: 'UTILITY',
    });
    expect(sub.components[0].text).toContain('{{1}}');
    expect(sub.components[0].example.body_text[0]).toHaveLength(3);
  });
});

describe('waE164 (exact vendor matching)', () => {
  it('returns the full international number, so a different country code never matches', () => {
    expect(waE164('919876543210')).toBe('919876543210');
    expect(waE164('+91 98765 43210')).toBe('919876543210');
    // same last 10 digits, other country: must not equal the Indian number
    expect(waE164('449876543210')).not.toBe('919876543210');
    expect(waE164('12')).toBeNull();
    expect(waE164('')).toBeNull();
  });
});
