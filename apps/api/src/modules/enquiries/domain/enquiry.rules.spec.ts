import { keepStoredCargo } from './enquiry.rules';

describe('keepStoredCargo', () => {
  const stored = {
    loadType: 'PART_LOAD',
    cargoClass: 'ODC',
    weightT: '42.5',
    cargoLengthFt: '40',
    cargoWidthFt: '12',
    cargoHeightFt: '14.5',
  };

  it('keeps the stored load type, class, sizes and weight when the edit leaves them out', () => {
    const edit: { qty: number; loadType?: string } = { qty: 3 };
    expect(keepStoredCargo(edit, stored)).toEqual({
      qty: 3,
      loadType: 'PART_LOAD',
      cargoClass: 'ODC',
      weightT: 42.5,
      cargoLengthFt: 40,
      cargoWidthFt: 12,
      cargoHeightFt: 14.5,
    });
  });

  it('uses what the edit sends, so a class change is never overridden', () => {
    const out = keepStoredCargo({ loadType: 'FTL', cargoClass: 'STANDARD', weightT: 10 }, stored);
    expect(out).toEqual({ loadType: 'FTL', cargoClass: 'STANDARD', weightT: 10 });
  });

  it('leaves a new line (nothing stored) as it is', () => {
    const added: { qty: number; loadType?: string } = { qty: 1 };
    expect(keepStoredCargo(added, undefined)).toEqual({ qty: 1 });
  });
});
