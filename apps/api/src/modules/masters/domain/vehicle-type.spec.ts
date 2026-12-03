import {
  findNearDuplicate,
  normalizeVehicleName,
  sameSpecification,
  vehicleTypeKey,
} from './vehicle-type';

describe('vehicle type near-duplicates', () => {
  it('treats "32ft" and "32 ft" and "32 FT." as the same name', () => {
    expect(normalizeVehicleName('32ft')).toBe(normalizeVehicleName('32 ft'));
    expect(normalizeVehicleName('32 FT.')).toBe(normalizeVehicleName('32ft'));
    expect(normalizeVehicleName('32 feet')).toBe(normalizeVehicleName('32ft'));
  });
  it('keeps different lengths and series apart', () => {
    expect(normalizeVehicleName('32ft SXL')).not.toBe(normalizeVehicleName('32ft MXL'));
    expect(normalizeVehicleName('20ft')).not.toBe(normalizeVehicleName('24ft'));
  });
  it('key includes the category', () => {
    expect(vehicleTypeKey({ category: 'OPEN', name: '32ft' })).not.toBe(
      vehicleTypeKey({ category: 'CONTAINER', name: '32ft' }),
    );
  });
  it('flags a near duplicate by name', () => {
    const existing = [{ category: 'CONTAINER', name: '32ft SXL', lengthFt: 32 }];
    const hit = findNearDuplicate({ category: 'CONTAINER', name: '32 ft sxl' }, existing);
    expect(hit?.reason).toBe('NAME');
    expect(findNearDuplicate({ category: 'OPEN', name: '32 ft sxl' }, existing)).toBeUndefined();
  });
  it('flags an exact specification match under another name', () => {
    const a = {
      category: 'CONTAINER',
      name: 'Big truck',
      lengthFt: 32,
      body: 'Closed',
      axle: '3',
      capacityT: 20,
    };
    const b = {
      category: 'CONTAINER',
      name: '32 foot closed',
      lengthFt: 32,
      body: 'closed',
      axle: '3',
      capacityT: 20,
    };
    expect(sameSpecification(a, b)).toBe(true);
    expect(findNearDuplicate(b, [a])?.reason).toBe('SPEC');
  });
  it('does not treat two spec-less types as identical', () => {
    expect(
      sameSpecification({ category: 'OPEN', name: 'a' }, { category: 'OPEN', name: 'b' }),
    ).toBe(false);
  });
});
