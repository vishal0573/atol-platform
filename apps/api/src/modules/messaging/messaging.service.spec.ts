import { UnrecoverableError } from 'bullmq';
import { resolveTemplateCode } from '../whatsapp/domain/template-render';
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
  const executeRaw = jest.fn().mockResolvedValue(1);
  // one joined row: the message plus its contact's consent columns (`contact: null` = the contact row is gone)
  const row =
    opts.msg === null
      ? undefined
      : {
          ...base,
          ...(opts.msg ?? {}),
          ...(opts.contact === null
            ? { hasContact: false }
            : {
                hasContact: true,
                contactActive: true,
                waOptInAt: new Date('2026-01-01'),
                waOptOutAt: null,
                ...(opts.contact ?? {}),
              }),
        };
  const updateMany = jest.fn().mockResolvedValue({ count: 1 });
  const prisma = {
    message: { update, updateMany },
    $queryRaw: jest.fn().mockResolvedValue(row ? [row] : []),
    $executeRaw: executeRaw,
  };
  const send = opts.send ?? jest.fn().mockResolvedValue({ providerMsgId: 'p1' });
  const svc = new MessagingService(
    prisma as never,
    { get: (k: string) => (k === 'MESSAGING_CONCURRENCY' ? 1 : 5) } as never,
    { for: () => ({ name: 'x', send }) } as never,
    { on: jest.fn() } as never,
  );
  return { svc, update, updateMany, send, executeRaw };
}

describe('MessagingService.deliver', () => {
  it('sends a queued message and records the provider id', async () => {
    const { svc, update, executeRaw } = make({});
    await expect(svc.deliver('m1')).resolves.toBe('SENT');
    expect(update).not.toHaveBeenCalled();
    expect(executeRaw).toHaveBeenCalledTimes(1);
    // template strings: [sql parts], ids, sentAt, providerMsgId, ...
    expect(executeRaw.mock.calls[0][1]).toEqual(['m1']);
    expect(executeRaw.mock.calls[0][3]).toEqual(['p1']);
  });

  it('a send guard can hold a queued message: it is recorded SUPPRESSED with the guard code and never sent', async () => {
    const { svc, send, updateMany } = make({});
    svc.onBeforeSend(() => Promise.resolve('PUSH_SEEN'));
    await expect(svc.deliver('m1')).resolves.toBe('SUPPRESSED');
    expect(send).not.toHaveBeenCalled();
    expect(updateMany.mock.calls[0][0].data).toMatchObject({
      status: 'SUPPRESSED',
      errorCode: 'PUSH_SEEN',
    });
  });

  it('is idempotent: a message that is not QUEUED is skipped', async () => {
    const { svc, send } = make({ msg: { ...base, status: 'SENT' } });
    await expect(svc.deliver('m1')).resolves.toBe('SKIPPED');
    expect(send).not.toHaveBeenCalled();
  });

  it('suppresses WhatsApp to a contact that opted out after queueing', async () => {
    const { svc, send, update } = make({
      contact: {
        contactActive: true,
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
      contact: { contactActive: true, waOptInAt: null, waOptOutAt: null },
    });
    await expect(svc.deliver('m1')).resolves.toBe('SENT');
  });

  it('rethrows a retryable error and keeps the message QUEUED until the last attempt', async () => {
    const { svc, update } = make({ send: jest.fn().mockRejectedValue(new Error('timeout')) });
    await expect(svc.deliver('m1', { made: 0, max: 5 })).rejects.toThrow('timeout');
    expect(update.mock.calls[0][0].data.status).toBeUndefined();
    expect(update.mock.calls[0][0].data.errorCode).toBe('SEND_ERROR');
  });

  it('a database error after the provider accepted the message never sends it again', async () => {
    const { svc, send, update, executeRaw } = make({});
    executeRaw.mockRejectedValueOnce(new Error("Can't reach database server"));
    let saved: unknown;
    const save = jest.fn(async (x: unknown) => {
      saved = x;
    });
    // first attempt: sent, checkpointed on the job, then recording SENT fails -> the job is retried
    await expect(svc.deliver('m1', { made: 0, max: 5 }, { save })).rejects.toThrow("Can't reach");
    expect(send).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ id: 'm1', providerMsgId: 'p1' }));
    // it is not treated as a send failure: no error code, never FAILED
    expect(update).not.toHaveBeenCalled();
    // retry: the checkpoint is recorded, the provider is not called a second time
    await expect(
      svc.deliver('m1', { made: 1, max: 5 }, { sent: saved as never, save }),
    ).resolves.toBe('SENT');
    expect(send).toHaveBeenCalledTimes(1);
    expect(executeRaw).toHaveBeenCalledTimes(2);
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

describe('MessagingService.deliver status batching', () => {
  it('concurrent sends share one UPDATE and each job waits for it', async () => {
    const executeRaw = jest.fn().mockResolvedValue(3);
    const rows = [1, 2, 3].map((n) => ({
      ...base,
      id: `m${n}`,
      idempotencyKey: `k${n}`,
      hasContact: true,
      contactActive: true,
      waOptInAt: new Date('2026-01-01'),
      waOptOutAt: null,
    }));
    const prisma = {
      message: { update: jest.fn() },
      $queryRaw: jest.fn().mockImplementation(async () => [rows.shift()]),
      $executeRaw: executeRaw,
    };
    const svc = new MessagingService(
      prisma as never,
      { get: (k: string) => (k === 'MESSAGING_CONCURRENCY' ? 3 : 5) } as never,
      {
        for: () => ({ name: 'x', send: jest.fn().mockResolvedValue({ providerMsgId: 'p' }) }),
      } as never,
      { on: jest.fn() } as never,
    );
    await expect(
      Promise.all([svc.deliver('m1'), svc.deliver('m2'), svc.deliver('m3')]),
    ).resolves.toEqual(['SENT', 'SENT', 'SENT']);
    expect(executeRaw).toHaveBeenCalledTimes(1);
    expect(executeRaw.mock.calls[0][1]).toEqual(['m1', 'm2', 'm3']);
  });

  it('a failed batch update fails the jobs so BullMQ retries them', async () => {
    const { svc, executeRaw } = make({});
    executeRaw.mockRejectedValueOnce(new Error('db down'));
    await expect(svc.deliver('m1', { made: 0, max: 5 })).rejects.toThrow('db down');
  });
});

describe('MessagingService.enqueueMany', () => {
  const input = (n: number, over: object = {}) => ({
    channel: 'WHATSAPP' as const,
    idempotencyKey: `k${n}`,
    recipient: { vendorContactId: `c${n}` },
    templateCode: 'requirement_new',
    entityType: 'Placement',
    entityId: 'p1',
    ...over,
  });
  const contact = (n: number, over: object = {}) => ({
    id: `c${n}`,
    mobile: `99000000${n}`,
    whatsapp: null,
    isActive: true,
    waOptInAt: new Date('2026-01-01'),
    waOptOutAt: null,
    vendor: { language: 'EN', onboardingBranchId: 'b1' },
    users: null,
    ...over,
  });
  function build(existing: object[] = [], contacts: object[] = []) {
    const createManyAndReturn = jest
      .fn()
      .mockImplementation(
        async ({ data }: { data: { idempotencyKey: string; status?: string }[] }) =>
          data.map((d, i) => ({
            id: `id-${d.idempotencyKey}`,
            status: d.status ?? 'QUEUED',
            idempotencyKey: d.idempotencyKey,
            i,
          })),
      );
    const addBulk = jest.fn().mockResolvedValue([]);
    const prisma = {
      message: {
        findMany: jest.fn().mockResolvedValue(existing),
        createManyAndReturn,
      },
      vendorContact: { findMany: jest.fn().mockResolvedValue(contacts) },
      employee: { findMany: jest.fn().mockResolvedValue([]) },
      messageTemplate: {
        findMany: jest
          .fn()
          .mockResolvedValue([
            { id: 't1', code: resolveTemplateCode('requirement_new'), language: 'EN' },
          ]),
      },
      placement: { findUnique: jest.fn().mockResolvedValue({ branchId: 'b9' }) },
    };
    const svc = new MessagingService(
      prisma as never,
      { get: () => 5 } as never,
      {} as never,
      { on: jest.fn(), addBulk } as never,
    );
    return { svc, prisma, addBulk, createManyAndReturn };
  }

  it('stores the rows with one INSERT and queues the jobs with one addBulk', async () => {
    const { svc, prisma, addBulk, createManyAndReturn } = build([], [contact(1), contact(2)]);
    const out = await svc.enqueueMany([input(1), input(2)]);
    expect(out.map((r) => r?.duplicate)).toEqual([false, false]);
    expect(createManyAndReturn).toHaveBeenCalledTimes(1);
    expect(prisma.vendorContact.findMany).toHaveBeenCalledTimes(1);
    expect(prisma.messageTemplate.findMany).toHaveBeenCalledTimes(1);
    expect(addBulk).toHaveBeenCalledTimes(1);
    expect(addBulk.mock.calls[0][0].map((j: { opts: { jobId: string } }) => j.opts.jobId)).toEqual([
      'msg_id-k1',
      'msg_id-k2',
    ]);
    const rows = createManyAndReturn.mock.calls[0][0].data;
    expect(rows[0]).toMatchObject({
      templateId: 't1',
      recipientAddress: '990000001',
      branchId: 'b1',
      language: 'EN',
    });
  });

  it('is idempotent: an existing key is returned as a duplicate and a QUEUED one is re-queued', async () => {
    const { svc, addBulk, createManyAndReturn } = build(
      [{ id: 'old', status: 'QUEUED', idempotencyKey: 'k1' }],
      [contact(2)],
    );
    const out = await svc.enqueueMany([input(1), input(2)]);
    expect(out[0]).toEqual({ messageId: 'old', status: 'QUEUED', duplicate: true });
    expect(out[1]?.duplicate).toBe(false);
    expect(createManyAndReturn.mock.calls[0][0].data).toHaveLength(1);
    expect(addBulk.mock.calls[0][0]).toHaveLength(2);
  });

  it('records a contact without consent as SUPPRESSED and does not queue it', async () => {
    const { svc, addBulk } = build([], [contact(1, { waOptInAt: null })]);
    const out = await svc.enqueueMany([input(1)]);
    expect(out[0]).toMatchObject({ status: 'SUPPRESSED', duplicate: false });
    expect(addBulk).not.toHaveBeenCalled();
  });

  it('an unknown contact is skipped (null) and the others still go out', async () => {
    const { svc, createManyAndReturn } = build([], [contact(2)]);
    const out = await svc.enqueueMany([input(1), input(2)]);
    expect(out[0]).toBeNull();
    expect(out[1]?.messageId).toBe('id-k2');
    expect(createManyAndReturn.mock.calls[0][0].data).toHaveLength(1);
  });

  it('a key repeated inside the batch is created once', async () => {
    const { svc, createManyAndReturn } = build([], [contact(1)]);
    const out = await svc.enqueueMany([input(1), input(1)]);
    expect(createManyAndReturn.mock.calls[0][0].data).toHaveLength(1);
    expect(out[1]).toMatchObject({ messageId: 'id-k1', duplicate: true });
  });

  it('takes the branch from the requirement when the recipient has none', async () => {
    const { svc, prisma, createManyAndReturn } = build(
      [],
      [contact(1, { vendor: { language: 'HI', onboardingBranchId: null } })],
    );
    await svc.enqueueMany([input(1)]);
    expect(prisma.placement.findUnique).toHaveBeenCalledTimes(1);
    expect(createManyAndReturn.mock.calls[0][0].data[0].branchId).toBe('b9');
  });
});
