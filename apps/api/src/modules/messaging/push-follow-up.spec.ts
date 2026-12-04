import { PushFollowUpService, followUpKey } from './push-follow-up.service';

const user = { id: 'u1' } as never;

function build(over: Record<string, unknown> = {}) {
  const prisma = {
    message: {
      findFirst: jest.fn().mockResolvedValue({ id: 'p1', status: 'SENT', branchId: 'b1' }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUnique: jest.fn().mockResolvedValue({ id: 'wa1', status: 'QUEUED' }),
    },
    enquiry: { findUnique: jest.fn() },
    placement: { findUnique: jest.fn().mockResolvedValue({ status: 'POSTED' }) },
    ...over,
  };
  const messaging = { onBeforeSend: jest.fn(), cancelQueued: jest.fn() };
  const audit = { record: jest.fn() };
  const svc = new PushFollowUpService(prisma as never, messaging as never, audit as never);
  return { svc, prisma, messaging, audit };
}

describe('PushFollowUpService.markSeen', () => {
  it('marks the push READ, audits it and cancels the waiting WhatsApp copy', async () => {
    const { svc, prisma, messaging, audit } = build();
    await svc.markSeen(user, 'p1');
    expect(prisma.message.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'p1', channel: 'PUSH', recipientAddress: 'user:u1' },
      }),
    );
    expect(prisma.message.updateMany.mock.calls[0][0].data).toMatchObject({ status: 'READ' });
    expect(audit.record).toHaveBeenCalledTimes(1);
    expect(prisma.message.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { idempotencyKey: followUpKey('p1') } }),
    );
    expect(messaging.cancelQueued).toHaveBeenCalledWith('wa1', 'PUSH_SEEN');
  });

  it('is idempotent: a second call changes and audits nothing, yet still drops a waiting copy', async () => {
    const { svc, prisma, messaging, audit } = build();
    prisma.message.findFirst.mockResolvedValue({ id: 'p1', status: 'READ', branchId: null });
    prisma.message.updateMany.mockResolvedValue({ count: 0 });
    await svc.markSeen(user, 'p1');
    expect(audit.record).not.toHaveBeenCalled();
    expect(messaging.cancelQueued).toHaveBeenCalledTimes(1);
  });

  it("another user's (or a non-push) message is NOT_FOUND and untouched", async () => {
    const { svc, prisma } = build();
    prisma.message.findFirst.mockResolvedValue(null);
    await expect(svc.markSeen(user, 'p1')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(prisma.message.updateMany).not.toHaveBeenCalled();
  });

  it('does not cancel a copy that already left the queue', async () => {
    const { svc, prisma, messaging } = build();
    prisma.message.findUnique.mockResolvedValue({ id: 'wa1', status: 'SENT' });
    await svc.markSeen(user, 'p1');
    expect(messaging.cancelQueued).not.toHaveBeenCalled();
  });
});

describe('PushFollowUpService.guard (runs when the delayed WhatsApp copy comes due)', () => {
  const payload = { followUpOf: 'p1', requireOpen: true, kind: 'PLACEMENT', requirementId: 'r1' };

  it('unseen push and open requirement: the follow-up is sent', async () => {
    const { svc, prisma } = build();
    prisma.message.findUnique.mockResolvedValue({ status: 'SENT', readAt: null });
    await expect(svc.guard(payload)).resolves.toBeNull();
  });

  it('seen push: held as PUSH_SEEN', async () => {
    const { svc, prisma } = build();
    prisma.message.findUnique.mockResolvedValue({ status: 'READ', readAt: new Date() });
    await expect(svc.guard(payload)).resolves.toBe('PUSH_SEEN');
  });

  it('closed requirement: held, except for messages that do not require it open', async () => {
    const { svc, prisma } = build();
    prisma.message.findUnique.mockResolvedValue({ status: 'SENT', readAt: null });
    prisma.placement.findUnique.mockResolvedValue({ status: 'CANCELLED' });
    await expect(svc.guard(payload)).resolves.toBe('REQUIREMENT_CLOSED');
    await expect(svc.guard({ ...payload, requireOpen: undefined })).resolves.toBeNull();
  });

  it('messages that are not follow-ups are never held', async () => {
    const { svc, prisma } = build();
    await expect(svc.guard({ templateCode: 'x' })).resolves.toBeNull();
    expect(prisma.message.findUnique).not.toHaveBeenCalled();
  });
});
