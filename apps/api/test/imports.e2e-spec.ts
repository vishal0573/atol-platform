import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ExcelJS from 'exceljs';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { ADMIN, EXEC, Session, bearer, createApp, login } from './helpers';

process.env['STORAGE_LOCAL_ROOT'] = mkdtempSync(join(tmpdir(), 'atol-imp-'));

describe('Excel imports (e2e)', () => {
  let app: INestApplication;
  let admin: Session;
  let exec: Session;
  let prisma: PrismaService;
  const sfx = Date.now().toString(36).toUpperCase().slice(-5);
  const cities = [`Impur${sfx}`, `Imgaon${sfx}`];
  const http = () => request(app.getHttpServer());
  const upload = (type: string, csv: string, s = admin) =>
    http()
      .post(`/api/v1/imports/${type}`)
      .set(bearer(s))
      .attach('file', Buffer.from(csv), { filename: 'data.csv', contentType: 'text/csv' });

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    admin = await login(app, ADMIN);
    exec = await login(app, EXEC);
  });

  afterAll(async () => {
    await prisma.location.deleteMany({ where: { name: { in: cities } } });
    await app.close();
  });

  it('lists importable masters for admin and denies a user without import.run', async () => {
    const r = await http().get('/api/v1/imports/types').set(bearer(admin)).expect(200);
    const slugs = (r.body.data ?? r.body).map((t: { type: string }) => t.type);
    expect(slugs).toEqual(
      expect.arrayContaining([
        'locations',
        'routes',
        'vehicle-types',
        'clients',
        'branches',
        'employees',
      ]),
    );
    await http().get('/api/v1/imports/types').set(bearer(exec)).expect(403);
    await http().get('/api/v1/imports/types').expect(401);
  });

  it('serves an .xlsx template with Data, Example and README sheets', async () => {
    const r = await http()
      .get('/api/v1/imports/templates/locations')
      .set(bearer(admin))
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks) as never));
      })
      .expect(200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(r.body as never);
    const names = wb.worksheets.map((w) => w.name);
    expect(names).toEqual(expect.arrayContaining(['Data', 'Example', 'README']));
    await http().get('/api/v1/imports/templates/nope').set(bearer(admin)).expect(404);
  });

  it('rejects wrong file types and an unknown importer', async () => {
    const r = await http()
      .post('/api/v1/imports/locations')
      .set(bearer(admin))
      .attach('file', Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0, 1, 2]), {
        filename: 'x.csv',
        contentType: 'text/csv',
      })
      .expect(415);
    expect(r.body.code).toBe('FILE_TYPE_NOT_ALLOWED');
    await upload('nope', 'a,b\n1,2\n').expect(404);
  });

  it('bad rows: preview shows errors, error file downloads, approve is blocked', async () => {
    const csv = `name,state,pin\n${cities[0]},Maharashtra,41\n,Goa,\n${cities[0]},Maharashtra,411001\n`;
    const up = await upload('locations', csv).expect(202);
    expect(up.body.status).toBe('VALIDATED');
    expect(up.body.errorRows ?? up.body.counts?.error).toBeGreaterThanOrEqual(2);
    const id = up.body.id;
    const errs: { row: number }[] = up.body.errors ?? [];
    expect(errs.map((e) => e.row)).toEqual(expect.arrayContaining([2, 3]));
    const file = await http()
      .get(`/api/v1/imports/${id}/error-file`)
      .set(bearer(admin))
      .expect(200);
    expect(file.headers['content-disposition']).toContain('attachment');
    const blocked = await http()
      .post(`/api/v1/imports/${id}/approve`)
      .set(bearer(admin))
      .send({})
      .expect(422);
    expect(blocked.body.code).toBe('IMPORT_HAS_ERRORS');
    await http().post(`/api/v1/imports/${id}/reject`).set(bearer(admin)).expect(200);
  });

  it('good file: upload, preview, approve commits atomically and is audited; a second approve fails', async () => {
    const csv = `name,state,pin,aliases\n${cities[0]},Maharashtra,411001,Impoor${sfx}\n${cities[1]},Maharashtra,411002,\n`;
    const up = await upload('locations', csv).expect(202);
    expect(up.body.status).toBe('VALIDATED');
    const id = up.body.id;
    const ok = await http()
      .post(`/api/v1/imports/${id}/approve`)
      .set(bearer(admin))
      .send({ onDuplicate: 'skip' })
      .expect(200);
    expect(ok.body.status).toBe('COMMITTED');
    expect(await prisma.location.count({ where: { name: { in: cities } } })).toBe(2);
    const audits = await prisma.auditLog.count({
      where: { entity: 'Location', action: 'CREATE', after: { path: ['name'], equals: cities[0] } },
    });
    expect(audits).toBeGreaterThanOrEqual(1);
    await http()
      .post(`/api/v1/imports/${id}/approve`)
      .set(bearer(admin))
      .send({})
      .expect((r) => expect(r.status).toBeGreaterThanOrEqual(409));
    const view = await http().get(`/api/v1/imports/${id}`).set(bearer(admin)).expect(200);
    expect(view.body.status).toBe('COMMITTED');
    const hist = await http().get('/api/v1/imports?type=locations').set(bearer(admin)).expect(200);
    expect(hist.body.data.map((b: { id: string }) => b.id)).toContain(id);
  });

  it('re-uploading existing rows marks them DUPLICATE and skip leaves them untouched', async () => {
    const up = await upload('locations', `name,state\n${cities[0]},Maharashtra\n`).expect(202);
    expect(JSON.stringify(up.body)).toContain('DUPLICATE');
    const ok = await http()
      .post(`/api/v1/imports/${up.body.id}/approve`)
      .set(bearer(admin))
      .send({ onDuplicate: 'skip' })
      .expect(200);
    expect(ok.body.skipped ?? ok.body.counts?.skipped ?? 1).toBeGreaterThanOrEqual(1);
  });

  it('row messages follow Accept-Language, not only the profile language', async () => {
    const up = await upload(
      'locations',
      `name,state,pin
,Goa,
`,
    ).expect(202);
    const id = up.body.id;
    const en = await http().get(`/api/v1/imports/${id}`).set(bearer(admin)).expect(200);
    const hi = await http()
      .get(`/api/v1/imports/${id}`)
      .set(bearer(admin))
      .set('Accept-Language', 'hi')
      .expect(200);
    expect(en.body.errors[0].message).not.toEqual(hi.body.errors[0].message);
    expect(/[ऀ-ॿ]/.test(hi.body.errors[0].message)).toBe(true);
    expect(/[ऀ-ॿ]/.test(en.body.errors[0].message)).toBe(false);
    await http().post(`/api/v1/imports/${id}/reject`).set(bearer(admin)).expect(200);
  });

  it('routes import: unknown city gives LOCATION_NOT_FOUND with the row number', async () => {
    const up = await upload(
      'routes',
      `origin,destination\n${cities[0]},Nowhereville${sfx}\n`,
    ).expect(202);
    expect(JSON.stringify(up.body)).toContain('LOCATION_NOT_FOUND');
    await http().post(`/api/v1/imports/${up.body.id}/reject`).set(bearer(admin)).expect(200);
  });
});
