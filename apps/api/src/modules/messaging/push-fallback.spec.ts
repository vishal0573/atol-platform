import { PushFallbackService } from './push-fallback.service';

const failedPush = {
  id: 'm1',
  channel: 'PUSH',
  status: 'FAILED',
  recipientVendorContactId: 'c1',
  language: 'HI',
  entityType: 'Placement',
  entityId: 'p1',
  branchId: 'b1',
  payload: { templateCode: 'requirement_new', number: 'PLC-1' },
};

describe('PushFallbackService', () => {
  const build = (msg: unknown, duplicate = false) => {
    const enqueue = jest.fn().mockResolvedValue({ messageId: 'wa1', status: 'QUEUED', duplicate });
    const sendNow = jest.fn();
    const audit = { record: jest.fn() };
    const svc = new PushFallbackService(
      { message: { findUnique: jest.fn().mockResolvedValue(msg) } } as never,
      { enqueue, onFinalFailure: jest.fn(), sendNow } as never,
      audit as never,
    );
    return { svc, enqueue, audit, sendNow };
  };

  it('re-sends a failed vendor push once by WhatsApp with the same template and an audit entry', async () => {
    const { svc, enqueue, audit } = build(failedPush);
    expect(await svc.fallback('m1')).toBe('wa1');
    expect(enqueue).toHaveBeenCalledWith(
      expect.objectContaining({
        channel: 'WHATSAPP',
        idempotencyKey: 'pushfb:m1',
        templateCode: 'requirement_new',
        payload: { number: 'PLC-1' },
        language: 'HI',
        priority: 1,
      }),
    );
    expect(audit.record).toHaveBeenCalledTimes(1);
  });

  it('does not send twice, and ignores staff pushes and other channels', async () => {
    expect(await build(failedPush, true).svc.fallback('m1')).toBeNull();
    const staff = build({ ...failedPush, recipientVendorContactId: null });
    expect(await staff.svc.fallback('m1')).toBeNull();
    const wa = build({ ...failedPush, channel: 'WHATSAPP' });
    expect(await wa.svc.fallback('m1')).toBeNull();
    expect(staff.enqueue).not.toHaveBeenCalled();
    expect(wa.enqueue).not.toHaveBeenCalled();
  });

  it('a failed push whose timed follow-up is still waiting makes that copy due now instead of sending another', async () => {
    const { svc, sendNow, audit } = build(failedPush, true);
    expect(await svc.fallback('m1')).toBeNull();
    expect(sendNow).toHaveBeenCalledWith('wa1');
    expect(audit.record).not.toHaveBeenCalled();
  });
});
