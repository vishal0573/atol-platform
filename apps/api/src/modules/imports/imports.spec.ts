import { safeCell, sniffKind, readSheet } from './excel-io';
import { vehicleTypesImporter } from './importers/vehicle-types.importer';
import { vehicleTypeKey } from '../masters/domain/vehicle-type';
import { mapHeader, toPinRow } from '../../scripts/load-pincodes';

describe('excel-io', () => {
  it('prefixes formula-looking cells', () => {
    expect(safeCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(safeCell('-5+3')).toBe("'-5+3");
    expect(safeCell('Mumbai')).toBe('Mumbai');
    expect(safeCell(42)).toBe(42);
  });

  it('recognises xlsx, csv and binary junk', () => {
    expect(sniffKind(Buffer.from([0x50, 0x4b, 0x03, 0x04, 1, 2]))).toBe('xlsx');
    expect(sniffKind(Buffer.from('name,state\nPune,Maharashtra\n'))).toBe('csv');
    expect(sniffKind(Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x00, 0x01]))).toBeNull();
  });

  it('reads csv with row numbers, skipping blank rows and the BOM', async () => {
    const cols = vehicleTypesImporter.columns;
    const csv = '\uFEFFcategory,name*,length_ft\nOPEN,14ft,14\n\nCONTAINER,32ft SXL,32\n';
    const sheet = await readSheet(Buffer.from(csv), 'csv', cols);
    expect(sheet.rows.map((r) => r.rowNo)).toEqual([2, 4]);
    expect(sheet.rows[1]?.values['name']).toBe('32ft SXL');
  });
});

describe('vehicle types importer validation', () => {
  const ctx = () => ({
    existing: new Map([
      [vehicleTypeKey({ category: 'OPEN', name: '14ft' }), { id: 'x1', name: '14ft' }],
    ]),
    seen: new Map<string, number>(),
  });
  const v = vehicleTypesImporter.validateRow;

  it('accepts a good row', () => {
    const r = v(ctx(), { category: 'CONTAINER', name: '32ft SXL', length_ft: '32' }, 2);
    expect(r.issues).toEqual([]);
    expect(r.data).toMatchObject({ category: 'CONTAINER', name: '32ft SXL', lengthFt: 32 });
  });

  it('flags missing, bad enum and out-of-range values with column codes', () => {
    const r = v(ctx(), { category: 'BOAT', name: '', length_ft: '900' }, 3);
    const codes = r.issues.map((i) => `${i.column}:${i.code}`);
    expect(codes).toEqual(
      expect.arrayContaining(['category:INVALID_ENUM', 'name:REQUIRED', 'length_ft:OUT_OF_RANGE']),
    );
    expect(r.data).toBeUndefined();
  });

  it('marks near-identical existing names as duplicates ("14 ft" vs "14ft")', () => {
    const r = v(ctx(), { category: 'OPEN', name: '14 ft' }, 4);
    expect(r.duplicateOf?.id).toBe('x1');
    expect(r.issues).toEqual([]);
  });

  it('flags a repeat inside the same file with the first row number', () => {
    const c = ctx();
    v(c, { category: 'OPEN', name: '20ft' }, 2);
    const r = v(c, { category: 'OPEN', name: '20 FT' }, 5);
    expect(r.issues[0]).toMatchObject({ code: 'DUPLICATE_IN_FILE', params: { row: 2 } });
  });
});

describe('pincode loader helpers', () => {
  const map = mapHeader([
    'Circle Name',
    'Pincode',
    'OfficeName',
    'DistrictName',
    'StateName',
    'Latitude',
    'Longitude',
  ]);
  it('maps India Post headers', () => {
    expect(map).toMatchObject({ pin: 1, officeName: 2, district: 3, state: 4, lat: 5, lng: 6 });
  });
  it('title-cases and validates rows', () => {
    expect(
      toPinRow(['x', '452001', 'Indore GPO', 'INDORE', 'MADHYA PRADESH', '22.7', '75.8'], map),
    ).toMatchObject({
      pin: '452001',
      district: 'Indore',
      state: 'Madhya Pradesh',
      lat: 22.7,
    });
    expect(toPinRow(['x', '12', 'a', 'b', 'c', '', ''], map)).toBeNull();
    expect(toPinRow(['x', '452001', 'a', 'b', 'c', '99', 'NA'], map)).toMatchObject({
      lat: null,
      lng: null,
    });
  });
});
