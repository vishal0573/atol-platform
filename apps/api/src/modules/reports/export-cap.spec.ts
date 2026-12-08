import type { AuthUser } from '../../common/auth-user';
import { EXPORT_MAX_ROWS } from '../registers/registers.service';
import { AdoptionReportService } from './adoption-report.service';
import { WaResponseReportService } from './wa-response-report.service';
import { SlaReportExportService } from './sla-report-export.service';

/** An export over the register cap is refused with EXPORT_TOO_LARGE, never cut short (review leftover 2.1). */
describe('report exports above the cap', () => {
  const user = {} as AuthUser;
  const rows = (n: number) => ({ data: Array.from({ length: n }, () => ({})), meta: {} });

  it('adoption: refuses cap + 1 rows, allows exactly the cap', async () => {
    const svc = new AdoptionReportService({} as never, {} as never);
    const spy = jest.spyOn(svc, 'phoneOnly');
    spy.mockResolvedValueOnce(rows(EXPORT_MAX_ROWS + 1) as never);
    await expect(svc.exportRows(user, {} as never)).rejects.toMatchObject({
      code: 'EXPORT_TOO_LARGE',
    });
    spy.mockResolvedValueOnce(rows(EXPORT_MAX_ROWS) as never);
    await expect(svc.exportRows(user, {} as never)).resolves.toBeDefined();
    // it asks for one row more than the cap, so it can tell
    expect(spy.mock.calls[0]?.[2]).toBe(EXPORT_MAX_ROWS + 1);
  });

  it('WhatsApp response: refuses cap + 1 rows, allows exactly the cap', async () => {
    const svc = new WaResponseReportService({} as never, {} as never);
    const spy = jest.spyOn(svc, 'list');
    spy.mockResolvedValueOnce(rows(EXPORT_MAX_ROWS + 1) as never);
    await expect(svc.exportRows({} as never, user)).rejects.toMatchObject({
      code: 'EXPORT_TOO_LARGE',
    });
    spy.mockResolvedValueOnce(rows(EXPORT_MAX_ROWS) as never);
    await expect(svc.exportRows({} as never, user)).resolves.toBeDefined();
  });

  it('SLA: refuses when the breaches of the filter exceed the cap, and releases the export slot', async () => {
    const decr = jest.fn(async () => 0);
    const redis = {
      cache: { incr: jest.fn(async () => 1), expire: jest.fn(async () => 1), decr },
    };
    const query = {
      slaReport: jest.fn(async () => ({ totals: { count: EXPORT_MAX_ROWS + 1 }, items: [] })),
    };
    const svc = new SlaReportExportService(
      query as never,
      {} as never,
      redis as never,
      {} as never,
    );
    await expect(
      svc.export({} as never, { id: 'u1', language: 'en' } as AuthUser),
    ).rejects.toMatchObject({ code: 'EXPORT_TOO_LARGE' });
    expect(decr).toHaveBeenCalled();
  });
});
