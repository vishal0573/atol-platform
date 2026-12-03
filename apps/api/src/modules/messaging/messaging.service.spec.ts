import { UnrecoverableError } from 'bullmq';
import { MessagingService } from './messaging.service';
import { ProviderError } from './messaging.types';

const base = {
  id: 'm1',
  channel: 'WHATSAPP',
  status: 'QUEUED',
  recipientVendorContactId: 'c1',
  recipientAddress: '919900000001',
  language: 'HI',
  payload: { templateCode: 'REQ_NEW' },
  idempotencyKey: 'k1',
};

function make(opts: { msg?: object | null; contact?: object | null; send?: jest.Mock }) {
  const update = jest.fn().mockResolvedValue({});
  const prisma = {
    message: {
      findUnique: jest.fn().mockResolvedValue(opts.msg === undefined ? base : opts.msg),
      update,
    },
    vendorContact: {
      findUnique: jest
        .fn()
        .mockResolvedValue(
          opts.contact === undefined
            ? { isActive: true, waOptInAt: new Date('2026-01-01'), waOptOutAt: null }
            : opts.contact,
        ),
    },
  };
  const send = opts.send ?? jest.fn().mockResolvedValue({ providerMsgId: 'p1' });
  const svc = new MessagingService(
    prisma as never,
    { get: () => 5 } as never,
    { for: () => ({ name: 'x', send }) } as never,
    { on: jest.fn() } as never,
  );
  return { svc, update, send };
}

describe('MessagingService.deliver', () => {
  it('sends a queued message and records the provider id', async () => {
    const { svc, update } = make({});
    await expect(svc.deliver('m1')).resolves.toBe('SENT');
    expect(update.mock.calls[0][0].data).toMatchObject({ status: 'SENT', providerMsgId: 'p1' });
  });

  it('is idempotent: a message that is not QUEUED is skipped', async () => {
    const { svc, send } = make({ msg: { ...base, status: 'SENT' } });
    await expect(svc.deliver('m1')).resolves.toBe('SKIPPED');
    expect(send).not.toHaveBeenCalled();
  });

  it('suppresses WhatsApp to a contact that opted out after queueing', async () => {
    const { svc, send, update } = make({
      contact: {
        isActive: true,
        waOptInAt: new Date('2026-01-01'),
        waOptOutAt: new Date('2026-02-01'),
      },
    });
    await expect(svc.deliver('m1')).resolves.toBe('SUPPRESSED');
    expect(send).not.toHaveBeenCalled();
    expect(update.mock.calls[0][0].data).toMatchObject({
      status: 'SUPPRESSED',
      errorCode: 'NO_CONSENT',
    });
  });

  it('does not require consent for push', async () => {
    const { svc } = make({
      msg: { ...base, channel: 'PUSH' },
      contact: { isActive: true, waOptInAt: null, waOptOutAt: null },
    });
    await expect(svc.deliver('m1')).resolves.toBe('SENT');
  });

  it('rethrows a retryable error and keeps the message QUEUED until the last attempt', async () => {
    const { svc, update } = make({ send: jest.fn().mockRejectedValue(new Error('timeout')) });
    await expect(svc.deliver('m1', { made: 0, max: 5 })).rejects.toThrow('timeout');
    expect(update.mock.calls[0][0].data.status).toBeUndefined();
    expect(update.mock.calls[0][0].data.errorCode).toBe('SEND_ERROR');
  });

  it('marks FAILED on the last attempt', async () => {
    const { svc, update } = make({ send: jest.fn().mockRejectedValue(new Error('timeout')) });
    await expect(svc.deliver('m1', { made: 4, max: 5 })).rejects.toThrow('timeout');
    expect(update.mock.calls[0][0].data.status).toBe('FAILED');
  });

  it('fails permanent provider errors at once and stops retries', async () => {
    const { svc, update } = make({
      send: jest.fn().mockRejectedValue(new ProviderError('INVALID_NUMBER', 'bad number', false)),
    });
    await expect(svc.deliver('m1', { made: 0, max: 5 })).rejects.toBeInstanceOf(UnrecoverableError);
    expect(update.mock.calls[0][0].data).toMatchObject({
      status: 'FAILED',
      errorCode: 'INVALID_NUMBER',
    });
  });
});
