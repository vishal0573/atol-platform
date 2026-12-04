import { NumberingService } from './numbering.service';

describe('NumberingService', () => {
  const make = (values: number[]) => {
    const $queryRaw = jest.fn();
    for (const v of values) $queryRaw.mockResolvedValueOnce([{ value: v }]);
    return { svc: new NumberingService({ $queryRaw } as never), $queryRaw };
  };

  it('formats prefix, year and a six digit sequence', async () => {
    const { svc } = make([123]);
    await expect(svc.next('ENQ', new Date('2026-06-01T00:00:00Z'))).resolves.toBe(
      'ENQ-2026-000123',
    );
  });

  it('draws every number with its own statement on the shared client, never inside a caller transaction', async () => {
    const { svc, $queryRaw } = make([1, 2]);
    await expect(svc.next('PLC', new Date('2027-02-01T00:00:00Z'))).resolves.toBe(
      'PLC-2027-000001',
    );
    await expect(svc.next('PLC', new Date('2027-02-01T00:00:00Z'))).resolves.toBe(
      'PLC-2027-000002',
    );
    expect($queryRaw).toHaveBeenCalledTimes(2);
  });
});
