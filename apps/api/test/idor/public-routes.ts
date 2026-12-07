/**
 * Every @Public() route and what an unauthenticated / token-less caller must get. A new @Public route fails the
 * inventory test until it is listed here with its justification.
 */
export interface PublicSpec {
  why: string;
  /** Accepted statuses for a request with no credentials / a random token. 2xx is only listed where intended. */
  expect: number[];
  path?: Record<string, string>;
  body?: Record<string, unknown>;
  query?: Record<string, string>;
  headers?: Record<string, string>;
  /** For redirects: the Location must contain this text (an error outcome, never a connect). */
  location?: RegExp;
}

const REJECT = [400, 401, 403, 404, 410, 422];
const TOKEN = 'idor-random-token-0123456789abcdef0123456789abcdef';

export const PUBLIC_ROUTES: Record<string, PublicSpec> = {
  'GET /api/v1/health': { why: 'Liveness probe for the load balancer; no data.', expect: [200] },
  'GET /api/v1/public/helpdesk': {
    why: 'The sign-in screen shows "Call helpdesk" before anyone is signed in; returns only the helpdesk phone number (or null).',
    expect: [200],
  },
  'GET /api/v1/version': {
    why: 'Release identification for deploy checks: name, version, git sha, build time, migration level; no secrets.',
    expect: [200],
  },
  'GET /api/v1/metrics': {
    why: 'Prometheus scrape: skips the JWT guard but requires the METRICS_TOKEN bearer (served outside the /api/v1 prefix).',
    expect: [401, 404],
    headers: { authorization: `Bearer ${TOKEN}` },
  },
  'POST /api/v1/auth/login': {
    why: 'Credential exchange; wrong password must not authenticate.',
    expect: [401],
    body: {
      identifier: 'nobody@atol.test',
      password: 'wrong-pass',
      deviceId: 'idor-dev',
      platform: 'WEB',
      appFlavor: 'web',
    },
  },
  'POST /api/v1/auth/otp/request': {
    why: 'Always answers 200 with a challenge (no account enumeration, doc 06 2).',
    expect: [200],
    body: {
      mobile: `9${Math.floor(100000000 + Math.random() * 899999999)}`,
      purpose: 'LOGIN',
      deviceId: 'idor-dev',
    },
  },
  'POST /api/v1/auth/password/forgot': {
    why: 'Staff password reset step 1: always 200 with a challenge for any identifier (no account enumeration); the OTP only goes to the registered mobile of an active staff user.',
    expect: [200],
    body: { identifier: `idor-nobody-${Math.floor(Math.random() * 1e9)}@atol.test` },
  },
  'POST /api/v1/auth/password/reset': {
    why: 'Staff password reset step 2: an unknown identifier or code must not change any password (401); attempts are counted per challenge.',
    expect: [401],
    body: { identifier: 'idor-nobody@atol.test', code: '123456', newPassword: 'Idor-Pass-12345' },
  },
  'POST /api/v1/auth/otp/verify': {
    why: 'Unknown challenge must not authenticate.',
    expect: [401, 400],
    body: {
      challengeId: '00000000-0000-4000-8000-000000000000',
      code: '123456',
      deviceId: 'idor-dev',
      platform: 'ANDROID',
      appFlavor: 'partner',
    },
  },
  'POST /api/v1/auth/refresh': {
    why: 'Unknown refresh token must not authenticate.',
    expect: [401, 400],
    body: { refreshToken: TOKEN, deviceId: 'idor-dev' },
  },
  'GET /api/v1/email/accounts/oauth/callback': {
    why: 'OAuth redirect target; the signed state must verify.',
    expect: [302],
    location: /connect=(invalid|expired|denied)/,
    query: { code: 'x', state: 'forged-state' },
  },
  'GET /api/v1/files/signed/:token': {
    why: 'HMAC-signed file URL (doc 06 2.1); a forged token must not serve a file.',
    expect: REJECT,
    path: { token: TOKEN },
  },
  'GET /api/v1/public/feedback/:token': {
    why: 'Client feedback link; the token is the credential.',
    expect: REJECT,
    path: { token: TOKEN },
  },
  'POST /api/v1/public/feedback/:token': {
    why: 'Client feedback link; the token is the credential.',
    expect: REJECT,
    path: { token: TOKEN },
    body: { rating: 5 },
  },
  'GET /api/v1/public/quote-links/:token': {
    why: 'Single-use quote link; the token is the credential.',
    expect: REJECT,
    path: { token: TOKEN },
  },
  'POST /api/v1/public/quote-links/:token/quotes': {
    why: 'Single-use quote link; the token is the credential.',
    expect: REJECT,
    path: { token: TOKEN },
    body: { ratePaise: 100000, qtyAvailable: 1, availability: 'NOW' },
  },
  'POST /api/v1/public/quote-links/:token/decline': {
    why: 'Single-use quote link; the token is the credential.',
    expect: REJECT,
    path: { token: TOKEN },
    body: {},
  },
  'GET /api/v1/webhooks/whatsapp': {
    why: 'Meta verification handshake; wrong verify token must be refused.',
    expect: REJECT,
    query: { 'hub.mode': 'subscribe', 'hub.verify_token': 'wrong', 'hub.challenge': '1234' },
  },
  'POST /api/v1/webhooks/whatsapp': {
    why: 'HMAC-SHA256 raw-body signature required.',
    expect: REJECT,
    body: { entry: [] },
    headers: { 'X-Hub-Signature-256': 'sha256=deadbeef' },
  },
  'POST /api/v1/webhooks/whatsapp/flows': {
    why: 'Flow endpoint signature required.',
    expect: REJECT,
    body: { x: 1 },
    headers: { 'X-Hub-Signature-256': 'sha256=deadbeef' },
  },
  'POST /api/v1/webhooks/msg91': {
    why: 'Shared secret + allow-list required.',
    expect: REJECT,
    body: { x: 1 },
  },
  'GET /api/v1/integration/legacy/sync/:entity': {
    why: 'Legacy integration: X-Api-Key + IP allow-list.',
    expect: REJECT,
    path: { entity: 'clients' },
  },
  'POST /api/v1/integration/legacy/sync/:entity': {
    why: 'Legacy integration: X-Api-Key + IP allow-list.',
    expect: REJECT,
    path: { entity: 'clients' },
    body: {},
  },
  'POST /api/v1/integration/legacy/files': {
    why: 'Legacy integration: X-Api-Key + IP allow-list.',
    expect: REJECT,
    body: {},
  },
  'POST /api/v1/integration/legacy/tokens/consume': {
    why: 'Legacy integration: X-Api-Key + IP allow-list.',
    expect: REJECT,
    body: { token: TOKEN },
  },
  'POST /api/v1/integration/legacy/tokens/validate': {
    why: 'Legacy integration: X-Api-Key + IP allow-list.',
    expect: REJECT,
    body: { token: TOKEN },
  },
};
