import type { PrismaService } from '../../common/prisma/prisma.service';
import type { MessagingService } from '../messaging/messaging.service';
import { RequirementMessagingAdapter } from './messaging.adapter';

const recipient = (i: number) => ({
  id: `r${i}`,
  kind: 'VENDOR',
  employeeId: null,
  vendor: { language: 'EN', vendorContacts: [{ id: `c${i}` }] },
});

describe('RequirementMessagingAdapter', () => {
  const build = (rows: unknown[], enqueue: jest.Mock) => {
    const prisma = {
      requirementRecipient: { findMany: jest.fn().mockResolvedValue(rows) },
    } as unknown as PrismaService;
    return new RequirementMessagingAdapter(prisma, { enqueue } as unknown as MessagingService);
  };
  const msg = {
    kind: 'PLACEMENT',
    requirementId: 'p1',
    number: 'PLC-1',
    priority: 'NORMAL',
    version: 1,
    reason: 'POST',
    recipientIds: [],
  } as never;

  it('enqueues one message per recipient with the documented idempotency key', async () => {
    const enqueue = jest.fn().mockResolvedValue({});
    await build(
      Array.from({ length: 50 }, (_, i) => recipient(i)),
      enqueue,
    ).enqueueRequirement(msg);
    expect(enqueue).toHaveBeenCalledTimes(50);
    expect(enqueue.mock.calls[7][0]).toMatchObject({
      idempotencyKey: 'req:r7:v1:POST',
      channel: 'WHATSAPP',
      recipient: { vendorContactId: 'c7' },
      templateCode: 'requirement_new',
    });
  });

  it('runs a bounded number of enqueues at once', async () => {
    let active = 0;
    let peak = 0;
    const enqueue = jest.fn().mockImplementation(async () => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 2));
      active--;
      return {};
    });
    await build(
      Array.from({ length: 40 }, (_, i) => recipient(i)),
      enqueue,
    ).enqueueRequirement(msg);
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThanOrEqual(8);
  });

  it('a failing recipient does not stop the others', async () => {
    const enqueue = jest.fn().mockImplementation(async (i: { idempotencyKey: string }) => {
      if (i.idempotencyKey.includes(':r3:')) throw new Error('boom');
      return {};
    });
    await build(
      Array.from({ length: 10 }, (_, i) => recipient(i)),
      enqueue,
    ).enqueueRequirement(msg);
    expect(enqueue).toHaveBeenCalledTimes(10);
  });
});
