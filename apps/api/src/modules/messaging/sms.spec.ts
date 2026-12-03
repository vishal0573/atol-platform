import { SmsFallbackService } from './sms-fallback.service';
import { msisdn, renderSms, smsFallbackFor, smsParts } from './domain/sms';
import { Msg91Client } from './providers/msg91.client';

describe('SMS parts and cost units', () => {
  it('GSM text: 160 in one part, 153 per part when joined', () => {
    expect(smsParts('a'.repeat(160))).toMatchObject({ parts: 1, unicode: false });
    expect(smsParts('a'.repeat(161)).parts).toBe(2);
    expect(smsParts('a'.repeat(307)).parts).toBe(3);
  });
  it('Hindi is Unicode: 70 in one part, 67 per part when joined', () => {
    expect(smsParts('अ'.repeat(70))).toMatchObject({ parts: 1, unicode: true });
    expect(smsParts('अ'.repeat(71)).parts).toBe(2);
    expect(smsParts('अ'.repeat(135)).parts).toBe(3);
  });
  it('renders DLT variables and normalises the mobile number', () => {
    expect(renderSms('Req {{v1}} by {{v2}}', { v1: 'PL-1', v2: '5 pm' })).toBe('Req PL-1 by 5 pm');
    expect(msisdn('98765 43210')).toBe('919876543210');
    expect(msisdn('+91 98765-43210')).toBe('919876543210');
  });
});

describe('which failed WhatsApp alerts fall back', () => {
  it('maps critical templates and skips the rest', () => {
    expect(smsFallbackFor('otp_login', { otp: '123456' }, '')?.code).toBe('sms_otp');
    expect(
      smsFallbackFor('broker_selected', { req_no: 'PL-9', rate: '45000' }, '1800')?.vars,
    ).toMatchObject({ v1: 'PL-9', v3: '1800' });
    expect(smsFallbackFor('vendor_invite', {}, '')).toBeNull();
  });
  it('urgent requirement only, and escalation level 3 or 4 only', () => {
    expect(smsFallbackFor('requirement_posted', { req_no: 'PL-1' }, '')).toBeNull();
    expect(
      smsFallbackFor('requirement_posted', { req_no: 'PL-1', priority: 'URGENT' }, '')?.code,
    ).toBe('sms_requirement_urgent');
    expect(smsFallbackFor('escalation_alert', { level: 2 }, '')).toBeNull();
    expect(smsFallbackFor('escalation_alert', { level: 3 }, '')?.code).toBe('sms_escalation');
  });
});

describe('SmsFallbackService: once per failed message', () => {
  const failed = {
    id: 'm1',
    channel: 'WHATSAPP',
    status: 'FAILED',
    fallbackOfId: null,
    recipientVendorContactId: 'c1',
    language: 'HI',
    entityType: 'Placement',
    entityId: 'p1',
    branchId: 'b1',
    payload: { templateCode: 'broker_selected', req_no: 'PL-9', rate: '45000' },
  };
  function build(opts: { enabled?: boolean; fallbackCount?: number } = {}) {
    const enqueue = jest
      .fn()
      .mockResolvedValue({ messageId: 'sms1', status: 'QUEUED', duplicate: false });
    const prisma = {
      message: {
        findUnique: jest.fn().mockResolvedValue(failed),
        count: jest.fn().mockResolvedValue(opts.fallbackCount ?? 0),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    const svc = new SmsFallbackService(
      prisma as never,
      { enqueue, onFinalFailure: jest.fn() } as never,
      {
        get: jest.fn((k: string) =>
          Promise.resolve(k === 'sms.fallback' ? { enabled: true, costPaisePerPart: 20 } : ''),
        ),
      } as never,
      { isEnabled: () => opts.enabled ?? true } as never,
      { record: jest.fn() } as never,
    );
    return { svc, enqueue, prisma };
  }
  it('queues one SMS with a deterministic key and links it to the failed message', async () => {
    const { svc, enqueue, prisma } = build();
    expect(await svc.fallback('m1')).toBe('sms1');
    expect(enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        channel: 'SMS',
        idempotencyKey: 'smsfb:m1',
        templateCode: 'sms_broker_selected',
      }),
    );
    expect(prisma.message.update).toHaveBeenCalledWith({
      where: { id: 'sms1' },
      data: { fallbackOfId: 'm1' },
    });
  });
  it('does not send a second one when a fallback already exists', async () => {
    const { svc, enqueue } = build({ fallbackCount: 1 });
    expect(await svc.fallback('m1')).toBeNull();
    expect(enqueue).not.toHaveBeenCalled();
  });
  it('does nothing while SMS is disabled (no credentials)', async () => {
    const { svc, enqueue } = build({ enabled: false });
    expect(await svc.fallback('m1')).toBeNull();
    expect(enqueue).not.toHaveBeenCalled();
  });
});

describe('Msg91Client', () => {
  const cfg = { baseUrl: 'https://msg91.test', authKey: 'k', senderId: 'ATOLTR', timeoutMs: 1000 };
  it('posts the DLT flow with the auth key and reads the request id', async () => {
    const http = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ type: 'success', message: 'req-1' }),
    });
    const r = await new Msg91Client(cfg, http as never).sendFlow({
      templateId: 'T1',
      mobile: '919876543210',
      vars: { v1: 'PL-9' },
    });
    expect(r.requestId).toBe('req-1');
    const [url, init] = http.mock.calls[0] as [
      string,
      { headers: Record<string, string>; body: string },
    ];
    expect(url).toBe('https://msg91.test/api/v5/flow/');
    expect(init.headers['authkey']).toBe('k');
    expect(JSON.parse(init.body).recipients[0]).toMatchObject({
      mobiles: '919876543210',
      VAR1: 'PL-9',
    });
  });
  it('is not configured without credentials and never calls out', async () => {
    const http = jest.fn();
    await expect(
      new Msg91Client({ ...cfg, authKey: undefined }, http as never).sendFlow({
        templateId: 'T',
        mobile: '1',
        vars: {},
      }),
    ).rejects.toMatchObject({ code: 'PROVIDER_NOT_CONFIGURED', retryable: false });
    expect(http).not.toHaveBeenCalled();
  });
  it('retries 5xx and fails 4xx at once', async () => {
    const mk = (status: number) =>
      jest.fn().mockResolvedValue({
        ok: false,
        status,
        statusText: 'x',
        json: () => Promise.resolve({ type: 'error', message: 'no' }),
      });
    await expect(
      new Msg91Client(cfg, mk(503) as never).sendFlow({ templateId: 'T', mobile: '1', vars: {} }),
    ).rejects.toMatchObject({ retryable: true });
    await expect(
      new Msg91Client(cfg, mk(400) as never).sendFlow({ templateId: 'T', mobile: '1', vars: {} }),
    ).rejects.toMatchObject({ retryable: false });
  });
});
