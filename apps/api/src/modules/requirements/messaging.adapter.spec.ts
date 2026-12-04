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
  const build = (rows: unknown[], enqueueMany: jest.Mock) => {
    const prisma = {
      requirementRecipient: { findMany: jest.fn().mockResolvedValue(rows) },
    } as unknown as PrismaService;
    return new RequirementMessagingAdapter(prisma, { enqueueMany } as unknown as MessagingService);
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

  it('hands every recipient to one enqueueMany call with the documented idempotency key', async () => {
    const enqueueMany = jest.fn().mockResolvedValue([]);
    await build(
      Array.from({ length: 50 }, (_, i) => recipient(i)),
      enqueueMany,
    ).enqueueRequirement(msg);
    expect(enqueueMany).toHaveBeenCalledTimes(1);
    const inputs = enqueueMany.mock.calls[0][0];
    expect(inputs).toHaveLength(50);
    expect(inputs[7]).toMatchObject({
      idempotencyKey: 'req:r7:v1:POST',
      channel: 'WHATSAPP',
      recipient: { vendorContactId: 'c7' },
      templateCode: 'requirement_new',
    });
  });

  it('staff get push, branch rows and vendors without a contact get nothing', async () => {
    const enqueueMany = jest.fn().mockResolvedValue([]);
    await build(
      [
        { id: 'e1', kind: 'EMPLOYEE', employeeId: 'emp1', vendor: null },
        { id: 'b1', kind: 'BRANCH', employeeId: null, vendor: null },
        {
          id: 'v1',
          kind: 'VENDOR',
          employeeId: null,
          vendor: { language: 'HI', vendorContacts: [] },
        },
      ],
      enqueueMany,
    ).enqueueRequirement(msg);
    const inputs = enqueueMany.mock.calls[0][0];
    expect(inputs).toHaveLength(1);
    expect(inputs[0]).toMatchObject({ channel: 'PUSH', recipient: { employeeId: 'emp1' } });
  });

  it('a failing enqueue never throws into the post', async () => {
    const enqueueMany = jest.fn().mockRejectedValue(new Error('boom'));
    await expect(
      build([recipient(1)], enqueueMany).enqueueRequirement(msg),
    ).resolves.toBeUndefined();
  });
});
