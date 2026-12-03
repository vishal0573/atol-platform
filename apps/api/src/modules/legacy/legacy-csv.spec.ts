import { readCsv, writeCsv } from './legacy-csv';
import { camelKeys } from './legacy-inbound.service';
import { CSV_COLUMNS } from './legacy.constants';

describe('legacy CSV', () => {
  it('round trips the exchange columns, Hindi text and commas included', async () => {
    const cols = CSV_COLUMNS.customers;
    const body = await writeCsv(cols, [
      { external_id: 'X1', client_code: 'C1', gstin: '', name: 'श्री सीमेंट, मुंबई' },
    ]);
    expect(body.toString('utf8').split('\n')[0]).toBe('external_id,client_code,gstin,name');
    const parsed = await readCsv(body, cols, ['external_id', 'name']);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0]!.values['name']).toBe('श्री सीमेंट, मुंबई');
  });

  it('guards formula injection on the way out', async () => {
    const body = await writeCsv(['a'], [{ a: '=HYPERLINK("x")' }]);
    expect(body.toString('utf8')).toContain("'=HYPERLINK");
  });

  it('refuses a file without the required columns', async () => {
    const bad = Buffer.from('name,gstin\nX,\n');
    await expect(
      readCsv(bad, CSV_COLUMNS.customers, ['external_id', 'name']),
    ).rejects.toMatchObject({
      code: 'IMPORT_FILE_INVALID',
    });
  });

  it('maps snake_case headers to camelCase keys', () => {
    expect(camelKeys({ token_sha256: 'a', outstanding_paise: '5', externalId: 'x' })).toEqual({
      tokenSha256: 'a',
      outstandingPaise: '5',
      externalId: 'x',
    });
  });
});
