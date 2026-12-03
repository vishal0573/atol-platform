import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { ADMIN, BM, Session, bearer, createApp, login } from './helpers';

describe('Audit log query (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: Session;
  let bm: Session;
  const entityId = randomUUID();
  const entity = `E2eAudit${Date.now().toString(36)}`.slice(0, 40);
  const get = (s: Session, p: string) =>
    request(app.getHttpServer()).get(`/api/v1${p}`).set(bearer(s));

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    admin = await login(app, ADMIN);
    bm = await login(app, BM);
    const actor = (await prisma.user.findFirstOrThrow({ where: { email: ADMIN.identifier } })).id;
    for (let i = 0; i < 3; i++)
      await prisma.auditLog.create({
        data: {
          at: new Date(Date.now() - i * 60_000),
          actorId: actor,
          action: i === 0 ? 'UPDATE' : 'CREATE',
          entity,
          entityId,
          before:
            i === 0 ? { status: 'OPEN', clientRatePaise: 100, outstandingPaise: 7 } : undefined,
          after: {
            status: i === 0 ? 'QUOTING' : 'OPEN',
            clientRatePaise: 120,
            outstandingPaise: 9,
          },
        },
      });
  });

  afterAll(() => app.close());

  it('is admin only: a user without audit.view gets 403, anonymous 401', async () => {
    await get(bm, '/audit').expect(403);
    await get(bm, `/audit/${randomUUID()}`).expect(403);
    await request(app.getHttpServer()).get('/api/v1/audit').expect(401);
  });

  it('filters by entity, entityId, actor, action and date range, newest first', async () => {
    const all = await get(admin, `/audit?entity=${entity}&entityId=${entityId}`).expect(200);
    expect(all.body.data).toHaveLength(3);
    expect(all.body.data[0].action).toBe('UPDATE');
    const ats = all.body.data.map((r: { at: string }) => Date.parse(r.at));
    expect(ats).toEqual([...ats].sort((a, b) => b - a));
    const actorId = all.body.data[0].actorId;
    expect(
      (await get(admin, `/audit?entity=${entity}&actorId=${actorId}`).expect(200)).body.data,
    ).toHaveLength(3);
    expect(
      (await get(admin, `/audit?entity=${entity}&actorId=${randomUUID()}`).expect(200)).body.data,
    ).toHaveLength(0);
    expect(
      (await get(admin, `/audit?entity=${entity}&action=CREATE`).expect(200)).body.data,
    ).toHaveLength(2);
    const from = new Date(Date.now() - 30_000).toISOString();
    expect(
      (await get(admin, `/audit?entity=${entity}&from=${encodeURIComponent(from)}`).expect(200))
        .body.data,
    ).toHaveLength(1);
  });

  it('pages with an opaque cursor', async () => {
    const p1 = await get(admin, `/audit?entity=${entity}&limit=2&withTotal=true`).expect(200);
    expect(p1.body.data).toHaveLength(2);
    expect(p1.body.meta).toMatchObject({ limit: 2, total: 3 });
    const p2 = await get(
      admin,
      `/audit?entity=${entity}&limit=2&cursor=${p1.body.meta.nextCursor}`,
    ).expect(200);
    expect(p2.body.data).toHaveLength(1);
    expect(p2.body.meta.nextCursor).toBeNull();
  });

  it('masks confidential before/after values for callers without the field group', async () => {
    const res = await get(admin, `/audit?entity=${entity}&action=UPDATE`).expect(200);
    const row = res.body.data[0];
    expect(row.after).toEqual({ status: 'QUOTING', outstandingPaise: 9 }); // admin holds `outstanding` only
    expect(row.before).toEqual({ status: 'OPEN', outstandingPaise: 7 });
    expect(JSON.stringify(row.diff)).not.toContain('120');
    expect(row.diff).toEqual(
      expect.arrayContaining([
        { field: 'clientRatePaise', masked: true },
        { field: 'status', before: 'OPEN', after: 'QUOTING' },
      ]),
    );
    const one = await get(admin, `/audit/${row.id}`).expect(200);
    expect(one.body.after.clientRatePaise).toBeUndefined();
  });

  it('limits the range to 12 months and validates ids and dates', async () => {
    const r = await get(admin, `/audit?from=2020-01-01T00:00:00Z&to=2026-01-01T00:00:00Z`).expect(
      422,
    );
    expect(r.body.errors[0].code).toBe('RANGE_TOO_LONG');
    await get(admin, '/audit?entityId=nope').expect(422);
    await get(admin, '/audit?action=EXPLODE').expect(422);
  });
});
