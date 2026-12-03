import { emitRecipientUpdated } from './recipient-events';

describe('emitRecipientUpdated', () => {
  it('goes to the requirement room minus every recipient vendor room, never through toRequirement', async () => {
    const findMany = jest.fn().mockResolvedValue([{ vendorId: 'v1' }, { vendorId: 'v2' }]);
    const prisma = { requirementRecipient: { findMany } };
    const realtime = { toRequirement: jest.fn(), toRequirementExceptVendors: jest.fn() };
    await emitRecipientUpdated(prisma as never, realtime as never, 'placement', 'p1', {
      vendorId: 'v1',
      contactStatus: 'DECLINED',
    });
    expect(findMany.mock.calls[0]?.[0].where).toMatchObject({ placementId: 'p1' });
    expect(realtime.toRequirement).not.toHaveBeenCalled();
    expect(realtime.toRequirementExceptVendors).toHaveBeenCalledWith(
      'placement',
      'p1',
      ['v1', 'v2'],
      'recipient.updated',
      { vendorId: 'v1', contactStatus: 'DECLINED' },
    );
  });

  it('never throws into the caller when the lookup fails', async () => {
    const prisma = {
      requirementRecipient: { findMany: jest.fn().mockRejectedValue(new Error('x')) },
    };
    const realtime = { toRequirementExceptVendors: jest.fn() };
    await expect(
      emitRecipientUpdated(prisma as never, realtime as never, 'enquiry', 'e1', {}),
    ).resolves.toBeUndefined();
    expect(realtime.toRequirementExceptVendors).not.toHaveBeenCalled();
  });
});
