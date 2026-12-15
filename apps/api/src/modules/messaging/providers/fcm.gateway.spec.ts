import { FcmGateway } from './fcm.gateway';

const send = jest.fn().mockResolvedValue('name');
const initializeApp = jest.fn().mockReturnValue({ name: 'atol-fcm' });
jest.mock('firebase-admin/app', () => ({
  cert: jest.fn((x: unknown) => x),
  getApps: jest.fn(() => []),
  initializeApp: (...a: unknown[]) => initializeApp(...a),
}));
jest.mock('firebase-admin/messaging', () => ({ getMessaging: jest.fn(() => ({ send })) }));
jest.mock('node:fs', () => ({
  readFileSync: jest.fn((p: string) => {
    if (p === '/missing.json') throw new Error('ENOENT');
    return JSON.stringify({ project_id: 'p' });
  }),
}));

const gateway = (path?: string, json?: string) =>
  new FcmGateway({
    get: (k: string) =>
      k === 'FIREBASE_SERVICE_ACCOUNT_PATH'
        ? path
        : k === 'FIREBASE_SERVICE_ACCOUNT_JSON'
          ? json
          : undefined,
  } as never);

describe('FcmGateway', () => {
  beforeEach(() => jest.clearAllMocks());

  it('does not touch Firebase until the first send, then initialises once', async () => {
    const g = gateway('/sa.json');
    expect(initializeApp).not.toHaveBeenCalled();
    await g.send({ token: 't' });
    await g.send({ token: 't' });
    expect(initializeApp).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('fails permanently without a configured or readable service account', async () => {
    await expect(() => gateway(undefined).send({ token: 't' })).toThrow(
      expect.objectContaining({ code: 'PROVIDER_NOT_CONFIGURED', retryable: false }),
    );
    await expect(() => gateway('/missing.json').send({ token: 't' })).toThrow(
      expect.objectContaining({ code: 'PROVIDER_NOT_CONFIGURED' }),
    );
  });

  it('uses service-account JSON pasted in admin over the file path (D-114)', async () => {
    const g = gateway('/missing.json', JSON.stringify({ project_id: 'pasted' }));
    await g.send({ token: 't' });
    expect(initializeApp).toHaveBeenCalledWith(
      { credential: { project_id: 'pasted' } },
      expect.stringMatching(/^atol-fcm-/),
    );
  });
});
