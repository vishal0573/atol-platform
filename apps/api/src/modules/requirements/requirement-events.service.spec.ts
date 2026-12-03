import { RequirementEvents } from './requirement-events.service';

describe('RequirementEvents.allocation', () => {
  it('sends the requirement room a generic hint and only the line vendor its own detail', () => {
    const realtime = { toRequirement: jest.fn(), toVendor: jest.fn() };
    const events = new RequirementEvents(realtime as never, {} as never);
    events.allocation('p1', 3, 'CONFIRMED', 'v1');
    expect(realtime.toRequirement).toHaveBeenCalledWith('placement', 'p1', 'allocation.updated', {
      placementId: 'p1',
    });
    expect(realtime.toVendor).toHaveBeenCalledWith('v1', 'allocation.updated', {
      placementId: 'p1',
      lineNo: 3,
      status: 'CONFIRMED',
    });
  });

  it('does not address a vendor when the line has none', () => {
    const realtime = { toRequirement: jest.fn(), toVendor: jest.fn() };
    new RequirementEvents(realtime as never, {} as never).allocation('p1', 1, 'SELECTED', null);
    expect(realtime.toVendor).not.toHaveBeenCalled();
  });
});
