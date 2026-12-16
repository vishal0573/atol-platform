import { cargoDimensionsFor, validateCargo } from './cargo-rules';

describe('validateCargo', () => {
  it('accepts STANDARD without dimensions or weight and ignores junk sizes', () => {
    expect(validateCargo({ cargoClass: 'STANDARD' })).toEqual([]);
    expect(validateCargo({ cargoLengthFt: 500 })).toEqual([]);
  });

  it('requires all four values for ODC', () => {
    const errs = validateCargo({ cargoClass: 'ODC' });
    expect(errs.map((e) => `${e.field}:${e.code}`)).toEqual([
      'cargoLengthFt:REQUIRED',
      'cargoWidthFt:REQUIRED',
      'cargoHeightFt:REQUIRED',
      'weightT:REQUIRED',
    ]);
  });

  it('accepts a complete ODC and the 99.9 ft limit', () => {
    expect(
      validateCargo({
        cargoClass: 'ODC',
        cargoLengthFt: 99.9,
        cargoWidthFt: 12,
        cargoHeightFt: 14.5,
        weightT: 30,
      }),
    ).toEqual([]);
  });

  it('rejects zero, negative and too large ODC values', () => {
    const errs = validateCargo(
      { cargoClass: 'ODC', cargoLengthFt: 100, cargoWidthFt: 0, cargoHeightFt: -1, weightT: 0 },
      'lines.2.',
    );
    expect(errs.map((e) => `${e.field}:${e.code}`)).toEqual([
      'lines.2.cargoLengthFt:OUT_OF_RANGE',
      'lines.2.cargoWidthFt:OUT_OF_RANGE',
      'lines.2.cargoHeightFt:OUT_OF_RANGE',
      'lines.2.weightT:OUT_OF_RANGE',
    ]);
    expect(errs[0]?.params).toEqual({ min: 0.1, max: 99.9 });
  });

  it('requires only the weight for OVERWEIGHT, using the given weight field', () => {
    expect(validateCargo({ cargoClass: 'OVERWEIGHT' }, '', 'cargoWeightT')).toEqual([
      { field: 'cargoWeightT', code: 'REQUIRED' },
    ]);
    expect(validateCargo({ cargoClass: 'OVERWEIGHT', weightT: 45 })).toEqual([]);
  });
});

describe('cargoDimensionsFor', () => {
  it('keeps sizes for ODC and clears them otherwise', () => {
    const d = { cargoLengthFt: 20, cargoWidthFt: 10, cargoHeightFt: 12 };
    expect(cargoDimensionsFor('ODC', d)).toEqual(d);
    expect(cargoDimensionsFor('OVERWEIGHT', d)).toEqual({
      cargoLengthFt: null,
      cargoWidthFt: null,
      cargoHeightFt: null,
    });
  });
});
