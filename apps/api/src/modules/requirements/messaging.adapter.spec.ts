import type { PrismaService } from '../../common/prisma/prisma.service';
import type { MessagingService } from '../messaging/messaging.service';
import { FIRST_WAVE_PRIORITY, TAIL_PRIORITY } from '../messaging/messaging.types';
import { RequirementMessagingAdapter } from './messaging.adapter';

const recipient = (i: number, over: Record<string, unknown> = {}) => ({
  id: `r${i}`,
  kind: 'VENDOR',
  channel: 'WHATSAPP',
  employeeId: null,
  vendor: { language: 'EN', vendorContacts: [{ id: `c${i}`, users: null }] },
  ...over,
});
const withApp = (i: number, devices: unknown[]) =>
  recipient(i, {
    channel: 'PUSH',
    vendor: { language: 'EN', vendorContacts: [{ id: `c${i}`, users: { devices } }] },
  });

describe('RequirementMessagingAdapter', () => {
  const build = (
    rows: unknown[],
    enqueueMany: jest.Mock,
    env: Record<string, unknown> = { PUSH_ENABLED: true, MESSAGING_FIRST_WAVE: 20 },
    delayMin = 5,
  ) => {
    const prisma = {
      requirementRecipient: { findMany: jest.fn().mockResolvedValue(rows) },
    } as unknown as PrismaService;
    return new RequirementMessagingAdapter(
      prisma,
      { enqueueMany } as unknown as MessagingService,
      { get: (k: string) => env[k] } as never,
      { get: jest.fn().mockResolvedValue(delayMin) } as never,
    );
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

  describe('vendor channel (stored recipient channel)', () => {
    const channelsOf = async (rows: unknown[], env?: Record<string, unknown>) => {
      const enqueueMany = jest.fn().mockResolvedValue([]);
      await build(rows, enqueueMany, env).enqueueRequirement(msg);
      return (enqueueMany.mock.calls[0][0] as { channel: string }[]).map((i) => i.channel);
    };

    it('uses PUSH for a PUSH recipient whose contact has an app user with a device token', async () => {
      expect(await channelsOf([withApp(1, [{ id: 'd1' }])])).toEqual(['PUSH']);
    });

    it('falls back to WhatsApp when there is no device token, push is off, or the row says WhatsApp', async () => {
      expect(await channelsOf([withApp(1, [])])).toEqual(['WHATSAPP']);
      expect(
        await channelsOf([withApp(1, [{ id: 'd1' }])], {
          PUSH_ENABLED: false,
          MESSAGING_FIRST_WAVE: 20,
        }),
      ).toEqual(['WHATSAPP']);
      expect(await channelsOf([{ ...withApp(1, [{ id: 'd1' }]), channel: 'WHATSAPP' }])).toEqual([
        'WHATSAPP',
      ]);
      expect(await channelsOf([recipient(1, { channel: null })])).toEqual(['WHATSAPP']);
    });
  });

  describe('first wave priority (D-LT-9)', () => {
    it('queues the first N recipients ahead of the tail', async () => {
      const enqueueMany = jest.fn().mockResolvedValue([]);
      await build(
        Array.from({ length: 30 }, (_, i) => recipient(i)),
        enqueueMany,
        { PUSH_ENABLED: false, MESSAGING_FIRST_WAVE: 5 },
      ).enqueueRequirement(msg);
      const p = (enqueueMany.mock.calls[0][0] as { priority: number }[]).map((i) => i.priority);
      expect(p.slice(0, 5)).toEqual(Array(5).fill(FIRST_WAVE_PRIORITY));
      expect(p.slice(5)).toEqual(Array(25).fill(TAIL_PRIORITY));
      expect(FIRST_WAVE_PRIORITY).toBeLessThan(TAIL_PRIORITY);
    });
  });

  describe('push first, WhatsApp follows (M08)', () => {
    /** First call: the push; second call: the WhatsApp copies. */
    const run = async (priority: string, delayMin = 5, reason = 'POST') => {
      const enqueueMany = jest
        .fn()
        .mockResolvedValueOnce([{ messageId: 'push1', status: 'QUEUED', duplicate: false }])
        .mockResolvedValue([]);
      await build(
        [withApp(1, [{ id: 'd1' }])],
        enqueueMany,
        undefined,
        delayMin,
      ).enqueueRequirement({ ...(msg as object), priority, reason } as never);
      return enqueueMany;
    };

    it('normal: queues a delayed WhatsApp copy keyed by the push id, first-wave priority', async () => {
      const enqueueMany = await run('NORMAL');
      expect(enqueueMany).toHaveBeenCalledTimes(2);
      expect(enqueueMany.mock.calls[1][0]).toEqual([
        expect.objectContaining({
          channel: 'WHATSAPP',
          idempotencyKey: 'pushfb:push1',
          delayMs: 5 * 60_000,
          priority: FIRST_WAVE_PRIORITY,
          templateCode: 'requirement_new',
          payload: expect.objectContaining({ followUpOf: 'push1', requireOpen: true }),
        }),
      ]);
    });

    it('the delay is wall-clock minutes whatever the time of day (D-94)', async () => {
      jest.useFakeTimers();
      try {
        // 18:29 IST on a Saturday (one minute before closing), and 11:00 IST on a Sunday (branch off day).
        for (const at of ['2026-12-05T12:59:00Z', '2026-12-06T05:30:00Z']) {
          jest.setSystemTime(new Date(at));
          const enqueueMany = await run('NORMAL', 7);
          expect(enqueueMany.mock.calls[1][0][0].delayMs).toBe(7 * 60_000);
        }
      } finally {
        jest.useRealTimers();
      }
    });

    it('urgent and critical: both at once (no delay)', async () => {
      for (const p of ['URGENT', 'CRITICAL']) {
        const copy = (await run(p)).mock.calls[1][0][0];
        expect(copy.delayMs).toBeUndefined();
        expect(copy.idempotencyKey).toBe('pushfb:push1');
      }
    });

    it('a delay of 0 sends both at once for normal requirements too', async () => {
      expect((await run('NORMAL', 0)).mock.calls[1][0][0].delayMs).toBeUndefined();
    });

    it('a cancellation copy is not held back when the requirement is closed', async () => {
      const copy = (await run('NORMAL', 5, 'CANCEL')).mock.calls[1][0][0];
      expect(copy.payload.requireOpen).toBeUndefined();
    });

    it('WhatsApp-only vendors and staff get no follow-up copy', async () => {
      const enqueueMany = jest.fn().mockResolvedValue([]);
      await build([recipient(1)], enqueueMany).enqueueRequirement(msg);
      expect(enqueueMany).toHaveBeenCalledTimes(1);
    });
  });
});
