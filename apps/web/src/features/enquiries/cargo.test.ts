import { describe, expect, it } from 'vitest';
import { cargoBody, cargoIssues, cargoSizeText, vehicleFitsCargo } from './cargo';

const run = (c: Parameters<typeof cargoIssues>[0], weight: number | null | undefined) => {
  const out: string[] = [];
  cargoIssues(c, weight, 'weightT', (field) => out.push(field));
  return out;
};

describe('cargo rules (mirror of the server)', () => {
  it('standard needs nothing', () => {
    expect(run({ cargoClass: 'STANDARD' }, null)).toEqual([]);
    expect(run({}, null)).toEqual([]);
  });
  it('ODC needs the three sizes and the weight', () => {
    expect(run({ cargoClass: 'ODC' }, null)).toEqual([
      'cargoLengthFt',
      'cargoWidthFt',
      'cargoHeightFt',
      'weightT',
    ]);
    expect(
      run({ cargoClass: 'ODC', cargoLengthFt: 99.9, cargoWidthFt: 10, cargoHeightFt: 12 }, 30),
    ).toEqual([]);
    expect(
      run({ cargoClass: 'ODC', cargoLengthFt: 100, cargoWidthFt: 10, cargoHeightFt: 12 }, 30),
    ).toEqual(['cargoLengthFt']);
  });
  it('overweight needs only the weight', () => {
    expect(run({ cargoClass: 'OVERWEIGHT' }, undefined)).toEqual(['weightT']);
    expect(run({ cargoClass: 'OVERWEIGHT' }, 80)).toEqual([]);
  });
  it('sends sizes only for ODC', () => {
    expect(cargoBody({ cargoClass: 'OVERWEIGHT', cargoLengthFt: 5 }).cargoLengthFt).toBeUndefined();
    expect(cargoBody({ cargoClass: 'ODC', cargoLengthFt: 5 }).cargoLengthFt).toBe(5);
    expect(cargoBody({}).loadType).toBe('FTL');
  });
  it('formats the size of an ODC record', () => {
    expect(
      cargoSizeText({
        cargoClass: 'ODC',
        cargoLengthFt: '20.0',
        cargoWidthFt: 8,
        cargoHeightFt: 9,
      }),
    ).toBe('20 × 8 × 9 ft');
    expect(cargoSizeText({ cargoClass: 'STANDARD' })).toBeUndefined();
  });
});

describe('vehicleFitsCargo', () => {
  it('warns only when the type is marked for a lighter class than the load', () => {
    expect(vehicleFitsCargo('STANDARD', 'ODC')).toBe(false);
    expect(vehicleFitsCargo('STANDARD', 'OVERWEIGHT')).toBe(false);
    expect(vehicleFitsCargo('OVERWEIGHT', 'ODC')).toBe(false);
    expect(vehicleFitsCargo('ODC', 'OVERWEIGHT')).toBe(true);
    expect(vehicleFitsCargo('STANDARD', 'STANDARD')).toBe(true);
    expect(vehicleFitsCargo(undefined, 'ODC')).toBe(true);
  });
});
