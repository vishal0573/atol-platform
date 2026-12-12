import { LG } from './legacy-env'; // must stay first: sets the legacy env before AppModule is imported
import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { createServer, Server } from 'node:http';
import { join } from 'node:path';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { RedisService } from '../src/common/redis/redis.service';
import { generateToken, sha256Token } from '../src/modules/legacy/domain/placement-token';
import { TimersService } from '../src/modules/requirements/timers.service';
import { LegacyConfig } from '../src/modules/legacy/legacy.config';
import { LegacySyncService } from '../src/modules/legacy/legacy-sync.service';
import { LegacyTokensService } from '../src/modules/legacy/legacy-tokens.service';
import {
  ADMIN,
  BM,
  EXEC,
  Session,
  bearer,
  createApp,
  createStaffUser,
  deleteUsers,
  login,
} from './helpers';

const { sfx, exchange, key: LEGACY_KEY, outKey: OUT_KEY } = LG;

/** The fake legacy system: pull queue for the API route, a record of what the platform pushed, a switch to fail. */
const legacy = {
  server: undefined as Server | undefined,
  fail: false,
  outstanding: [] as Record<string, unknown>[],
  pushed: [] as { entity: string; body: string; auth: string | undefined }[],
};

function startFakeLegacy(): Promise<void> {
  legacy.server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      const url = new URL(req.url ?? '/', 'http://x');
      const entity = url.pathname.split('/').pop() ?? '';
      if (legacy.fail) {
        res.statusCode = 503;
        return res.end('down');
      }
      res.setHeader('content-type', 'application/json');
      if (req.method === 'GET') {
        const items =
          entity === 'outstanding' && !url.searchParams.get('cursor') ? legacy.outstanding : [];
        return res.end(JSON.stringify({ items, nextCursor: items.length ? 'c1' : null }));
      }
      legacy.pushed.push({
        entity,
        body: Buffer.concat(chunks).toString('utf8'),
        auth: req.headers.authorization,
      });
      res.end(JSON.stringify({ accepted: 1 }));
    });
  });
  return new Promise((resolve) => legacy.server!.listen(LG.fakePort, '127.0.0.1', () => resolve()));
}

describe('Legacy integration (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: Session;
  let bm: Session;
  let sync: LegacySyncService;
  let tokens: LegacyTokensService;
  let cfg: LegacyConfig;
  let timersSchedule: jest.SpyInstance;
  let hmacKey: string;
  let placementId: string;
  let placementNo: string;
  let clientId: string;
  const clientCode = `LG${sfx}`.toUpperCase();
  const cleanup = { users: [] as string[], roles: [] as string[] };
  let issued: string; // the readable token of line 1 (used up in the tests)
  let openToken: string; // the readable token of line 2 (stays open)

  const http = () => request(app.getHttpServer());
  const api = '/api/v1/integration/legacy';
  const key = (r: request.Test) => r.set('X-Api-Key', LEGACY_KEY);

  beforeAll(async () => {
    await startFakeLegacy();
    app = await createApp();
    prisma = app.get(PrismaService);
    sync = app.get(LegacySyncService);
    tokens = app.get(LegacyTokensService);
    cfg = app.get(LegacyConfig);
    // no queue worker in tests: a run that is queued for now executes inline, a delayed one is left to the sweep
    timersSchedule = jest.spyOn(app.get(TimersService), 'schedule').mockResolvedValue(false);
    hmacKey = cfg.hmacKey;
    // runs of an earlier attempt leave cursors behind: start from a clean log (these tables belong to this module only)
    await prisma.legacySyncLog.deleteMany({});
    await prisma.legacyAccessLog.deleteMany({});
    // the alert is de-duplicated per administrator for a while: forget earlier runs' marks
    const marks = await app.get(RedisService).cache.keys('notif:dedupe:*:legacy:failed:*');
    if (marks.length) await app.get(RedisService).cache.del(...marks);
    admin = await login(app, ADMIN);
    bm = await login(app, BM);

    const bmUser = await prisma.user.findFirstOrThrow({
      where: { email: BM.identifier },
      include: { employee: true },
    });
    const base = await prisma.placement.findFirstOrThrow({
      where: { branchId: bmUser.employee!.homeBranchId! },
      orderBy: { createdAt: 'asc' },
    });
    const client = await prisma.client.create({
      data: { name: `Legacy Test ${sfx}`, code: clientCode },
    });
    clientId = client.id;
    placementNo = `E2E-LG-${sfx}`;
    const p = await prisma.placement.create({
      data: {
        number: placementNo,
        clientId: base.clientId,
        branchId: base.branchId,
        ownerId: base.ownerId,
        routeId: base.routeId,
        vehicleTypeId: base.vehicleTypeId,
        qtyRequired: 2,
        qtyConfirmed: 2,
        status: 'COMPLETED',
        closedAt: new Date(),
        loadingAt: new Date(),
        deadlineAt: new Date(),
      },
    });
    placementId = p.id;
    for (const n of [1, 2]) {
      await prisma.placementAllocation.create({
        data: {
          placementId,
          lineNo: n,
          source: 'OWN_FLEET',
          status: 'COMPLETED',
          vehicleRegNo: `MH12E2E${n}`,
          driverMobile: '9876543210',
        },
      });
    }
  });

  afterAll(async () => {
    legacy.server?.close();
    await prisma.placementToken.deleteMany({ where: { placementId } });
    await prisma.placementAllocation.deleteMany({ where: { placementId } });
    await prisma.placement.deleteMany({ where: { id: placementId } });
    await prisma.legacyExternalRef.deleteMany({ where: { localId: clientId } });
    await prisma.client.deleteMany({ where: { id: clientId } });
    await deleteUsers(app, cleanup.users);
    for (const id of cleanup.roles) await prisma.role.deleteMany({ where: { id } });
    await fs.rm(exchange, { recursive: true, force: true });
    await app.close();
  });

  describe('tokens (ATOL-624)', () => {
    it('issues one token per confirmed line, once, and stores no plain token', async () => {
      expect(await tokens.issueForPlacement(placementId)).toBe(2);
      expect(await tokens.issueForPlacement(placementId)).toBe(0); // idempotent
      const rows = await prisma.placementToken.findMany({ where: { placementId } });
      expect(rows).toHaveLength(2);
      for (const r of rows) {
        expect(r.tokenHash).toMatch(/^[0-9a-f]{64}$/);
        expect(r.token).toMatch(/^ATOL-\*{4}-/); // masked hint only
        expect(r.tokenEnc).not.toContain('ATOL');
        expect(r.status).toBe('ISSUED');
        expect(r.expiresAt!.getTime()).toBeGreaterThan(Date.now() + 29 * 86_400_000);
      }
    });

    it('lists tokens masked only, and reveals one full token on request (audited, no-store)', async () => {
      const res = await http()
        .get(`/api/v1/placements/${placementId}/tokens`)
        .set(bearer(bm))
        .expect(200);
      expect(res.body).toHaveLength(2);
      expect(res.body[0].token).toBeUndefined();
      expect(res.body[0].hint).toMatch(/^ATOL-\*{4}-/);
      expect(res.body[0].status).toBe('ISSUED');
      const rev = await http()
        .post(`/api/v1/placements/${placementId}/tokens/${res.body[0].id}/reveal`)
        .set(bearer(bm))
        .expect(200);
      expect(rev.headers['cache-control']).toContain('no-store');
      issued = rev.body.token as string;
      expect(issued).toMatch(/^ATOL(-[0-9A-Z]{4}){7}$/);
      const log = await prisma.auditLog.findFirst({
        where: { entity: 'PlacementToken', entityId: res.body[0].id, reason: 'REVEAL_SECRET' },
      });
      expect(log).not.toBeNull();
      expect(JSON.stringify(log)).not.toContain(issued);
      await http().get(`/api/v1/placements/${placementId}/tokens`).expect(401);
      await http()
        .post(`/api/v1/placements/${placementId}/tokens/${res.body[0].id}/reveal`)
        .expect(401);
    });

    it('rejects calls without a valid key (401) and logs them', async () => {
      await http().post(`${api}/tokens/validate`).send({ token: issued }).expect(401);
      await http()
        .post(`${api}/tokens/validate`)
        .set('X-Api-Key', 'wrong-key')
        .send({ token: issued })
        .expect(401);
      const logs = await prisma.legacyAccessLog.findMany({
        where: { kind: 'AUTH' },
        orderBy: { at: 'desc' },
        take: 2,
      });
      expect(logs.every((l) => l.outcome === 'REJECTED' && l.reason === 'UNAUTHENTICATED')).toBe(
        true,
      );
    });

    it('refuses typos, unknown tokens and gives no placement data', async () => {
      const typo = issued.slice(0, -1) + (issued.endsWith('A') ? 'B' : 'A');
      const r1 = await key(http().post(`${api}/tokens/validate`))
        .send({ token: typo })
        .expect(404);
      const r2 = await key(http().post(`${api}/tokens/validate`))
        .send({ token: generateToken(hmacKey) })
        .expect(404);
      for (const r of [r1, r2]) {
        expect(r.body.code).toBe('LEGACY_TOKEN_NOT_FOUND');
        expect(JSON.stringify(r.body)).not.toContain(placementNo);
      }
      const logs = await prisma.legacyAccessLog.findMany({
        where: { kind: 'TOKEN_VALIDATE', outcome: 'REJECTED' },
        orderBy: { at: 'desc' },
        take: 2,
      });
      expect(logs.map((l) => l.reason).sort()).toEqual(['CHECK_FAILED', 'NOT_FOUND']);
      // the log keeps the last four characters only
      expect(JSON.stringify(logs)).not.toContain(issued);
    });

    it('checks without consuming, then consumes once, idempotently for the same entry', async () => {
      const check = await key(http().post(`${api}/tokens/validate`))
        .send({ token: issued.toLowerCase(), consume: false })
        .expect(200);
      expect(check.body.status).toBe('ISSUED');
      expect(check.body.placement).toMatchObject({
        number: placementNo,
        qty: 1,
        vehicleRegNo: 'MH12E2E1',
        driverMobile: '9876543210',
      });
      const use = await key(http().post(`${api}/tokens/validate`))
        .send({ token: issued, entryRef: 'LEG-1001' })
        .expect(200);
      expect(use.body.status).toBe('CONSUMED');
      await key(http().post(`${api}/tokens/consume`))
        .send({ token: issued, legacyRef: 'LEG-1001' })
        .expect(200); // same entry again
      const other = await key(http().post(`${api}/tokens/consume`))
        .send({ token: issued, legacyRef: 'LEG-9999' })
        .expect(409);
      expect(other.body.code).toBe('LEGACY_TOKEN_UNUSABLE');
      expect(other.body.params.reason).toBe('USED');
      expect(JSON.stringify(other.body)).not.toContain(placementNo);
      const row = await prisma.placementToken.findFirstOrThrow({
        where: { legacyRef: 'LEG-1001' },
      });
      expect(row.useCount).toBe(1);
      expect(row.status).toBe('CONSUMED');
    });

    it('rejects revoked and expired tokens; cancelling revokes open tokens', async () => {
      const t2 = (
        await prisma.placementToken.findMany({ where: { placementId, status: 'ISSUED' } })
      )[0]!;
      const readable = (
        await http()
          .post(`/api/v1/placements/${placementId}/tokens/${t2.id}/reveal`)
          .set(bearer(bm))
          .expect(200)
      ).body.token as string;
      await prisma.placementToken.update({
        where: { id: t2.id },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      const exp = await key(http().post(`${api}/tokens/validate`))
        .send({ token: readable })
        .expect(409);
      expect(exp.body.params.reason).toBe('EXPIRED');
      await prisma.placementToken.update({
        where: { id: t2.id },
        data: { expiresAt: new Date(Date.now() + 86_400_000) },
      });
      expect(await tokens.revokeForPlacement(placementId, 'PLACEMENT_CANCELLED')).toBe(1);
      const rev = await key(http().post(`${api}/tokens/validate`))
        .send({ token: readable })
        .expect(409);
      expect(rev.body.params.reason).toBe('REVOKED');
      openToken = readable;
      // restore for the sync tests
      await prisma.placementToken.update({
        where: { id: t2.id },
        data: { status: 'ISSUED', revokedReason: null },
      });
    });

    it('rate limits the legacy caller (429) and logs it', async () => {
      const redis = app.get(RedisService);
      const minute = Math.floor(Date.now() / 60_000);
      await redis.cache.del(`legacy:rl:127.0.0.1:${minute}`);
      const codes: number[] = [];
      for (let i = 0; i < 36; i++) {
        const r = await key(http().post(`${api}/tokens/validate`)).send({ token: 'ATOL-0000' });
        codes.push(r.status);
      }
      expect(codes).toContain(429);
      expect(
        await prisma.legacyAccessLog.count({ where: { reason: 'RATE_LIMITED' } }),
      ).toBeGreaterThan(0);
      await redis.cache.del(`legacy:rl:127.0.0.1:${minute}`, `legacy:rl:127.0.0.1:${minute + 1}`);
    });

    it('exposes the token log only to integration.view', async () => {
      const res = await http()
        .get(`${api}/access-logs?outcome=REJECTED`)
        .set(bearer(admin))
        .expect(200);
      expect(res.body.data.length).toBeGreaterThan(0);
      expect(JSON.stringify(res.body)).not.toContain(issued);
      const exec = await login(app, EXEC);
      await http().get(`${api}/access-logs`).set(bearer(exec)).expect(403);
    });
  });

  describe('sync over the API route (ATOL-625/626)', () => {
    let failedRunId: string;

    it('pulls outstanding from legacy, updates the client, and marks the log OK', async () => {
      legacy.outstanding = [
        {
          externalId: `X-${sfx}`,
          clientCode,
          outstandingPaise: 12_345_600,
          asOf: new Date().toISOString(),
        },
        { externalId: 'X-none', clientCode: 'NOPE-NOPE', outstandingPaise: 1 },
      ];
      const run = await sync.createRun({
        entity: 'outstanding',
        direction: 'INBOUND',
        mode: 'API',
        trigger: 'MANUAL',
        runKey: `e2e-out-${sfx}`,
      });
      expect(
        await sync
          .createRun({
            ...{
              entity: 'outstanding',
              direction: 'INBOUND',
              mode: 'API',
              trigger: 'MANUAL' as const,
            },
            runKey: `e2e-out-${sfx}`,
          })
          .then((r) => r.id),
      ).toBe(run.id);
      expect(await sync.execute(run.id, 1)).toBe('PARTIAL');
      expect(await sync.execute(run.id, 1)).toBe('SKIPPED'); // a replayed job does nothing
      const log = await prisma.legacySyncLog.findUniqueOrThrow({ where: { id: run.id } });
      expect(log).toMatchObject({ recordsTotal: 2, recordsOk: 1, recordsFailed: 1, cursor: 'c1' });
      expect(JSON.stringify(log.errors)).toContain('CLIENT_NOT_FOUND');
      const c = await prisma.client.findUniqueOrThrow({ where: { id: clientId } });
      expect(c.outstandingPaise).toBe(12_345_600n);
      expect(
        await prisma.legacyExternalRef.count({
          where: { entity: 'customers', externalId: `X-${sfx}` },
        }),
      ).toBe(1);
    });

    it('shows outstanding read-only to roles with the field group, with a stale flag', async () => {
      const res = await http()
        .get(`${api}/outstanding?q=${clientCode}`)
        .set(bearer(admin))
        .expect(200);
      expect(res.body.data[0]).toMatchObject({
        code: clientCode,
        available: true,
        outstandingPaise: 12_345_600,
        stale: false,
      });
      await prisma.client.update({
        where: { id: clientId },
        data: { outstandingSyncedAt: new Date(Date.now() - 30 * 3_600_000) },
      });
      const stale = await http()
        .get(`${api}/outstanding?q=${clientCode}&stale=true`)
        .set(bearer(admin))
        .expect(200);
      expect(stale.body.data[0].stale).toBe(true);
      // never zero for a client without data
      const none = await prisma.client.create({
        data: { name: `No Data ${sfx}`, code: `ND${sfx}`.toUpperCase() },
      });
      const r = await http().get(`${api}/outstanding?q=ND${sfx}`).set(bearer(admin)).expect(200);
      expect(r.body.data[0]).toMatchObject({ available: false, outstandingPaise: null });
      await prisma.client.delete({ where: { id: none.id } });
    });

    it('denies the feed to a role without the outstanding field group', async () => {
      const perm = await prisma.permission.findUniqueOrThrow({ where: { code: 'clients.view' } });
      const role = await prisma.role.create({
        data: {
          code: `E2E_LG_${sfx}`.toUpperCase(),
          name: 'e2e no outstanding',
          dataScope: 'COMPANY',
          rolePermissions: { create: [{ permissionId: perm.id }] },
        },
      });
      cleanup.roles.push(role.id);
      const u = await createStaffUser(app, [role.code]);
      cleanup.users.push(u.id);
      const s = await login(app, u);
      const res = await http().get(`${api}/outstanding`).set(bearer(s)).expect(403);
      expect(res.body.code).toBe('FIELD_NOT_ALLOWED');
      expect(JSON.stringify(res.body)).not.toContain('12345600');
    });

    it('reports the balance feed as stale when the last good sync is older than 24 h', async () => {
      const fresh = await http().get(`${api}/status`).set(bearer(admin));
      expect(fresh.status).toBe(200);
      expect(fresh.body.balanceSync.stale).toBe(false);
      expect(fresh.body.mode).toBe('api');
      await prisma.legacySyncLog.updateMany({
        where: { entity: 'outstanding', status: { in: ['OK', 'PARTIAL'] } },
        data: { finishedAt: new Date(Date.now() - 30 * 3_600_000) },
      });
      const old = await http().get(`${api}/status`).set(bearer(admin)).expect(200);
      expect(old.body.balanceSync.stale).toBe(true);
    });

    it('retries a failing run three times, then fails it and alerts the administrators once', async () => {
      legacy.fail = true;
      const run = await sync.createRun({
        entity: 'outstanding',
        direction: 'INBOUND',
        mode: 'API',
        trigger: 'SCHEDULE',
        runKey: `e2e-fail-${sfx}`,
      });
      failedRunId = run.id;
      expect(await sync.execute(run.id, 1)).toBe('RETRYING');
      let row = await prisma.legacySyncLog.findUniqueOrThrow({ where: { id: run.id } });
      expect(row.nextRetryAt!.getTime()).toBeGreaterThan(Date.now());
      expect(row.error).toBe('LEGACY_HTTP_503');
      expect(await sync.execute(run.id, 2)).toBe('RETRYING');
      expect(await sync.execute(run.id, 3)).toBe('RETRYING');
      expect(
        await prisma.notification.count({
          where: { type: 'legacy.sync_failed', entityId: run.id },
        }),
      ).toBe(0);
      expect(await sync.execute(run.id, 4)).toBe('FAILED');
      row = await prisma.legacySyncLog.findUniqueOrThrow({ where: { id: run.id } });
      expect(row.status).toBe('FAILED');
      const adminUser = await prisma.user.findFirstOrThrow({ where: { email: ADMIN.identifier } });
      const n = await prisma.notification.findMany({
        where: { type: 'legacy.sync_failed', entityId: run.id, userId: adminUser.id },
      });
      expect(n).toHaveLength(1);
      expect(n[0]!.severity).toBe('CRITICAL');
    });

    it('lets an administrator retry the failed item; others cannot', async () => {
      await http()
        .post(`${api}/sync-logs/${failedRunId}/retry`)
        .set(bearer(bm))
        .set('Idempotency-Key', `retry-bm-${sfx}`)
        .expect(403);
      legacy.fail = false;
      // the fake legacy sends records only to a caller without a cursor: forget the earlier pulls' cursor
      await prisma.legacySyncLog.updateMany({
        where: { entity: 'outstanding' },
        data: { cursor: null },
      });
      legacy.outstanding = [
        {
          externalId: `X-${sfx}`,
          clientCode,
          outstandingPaise: 5_000,
          asOf: new Date().toISOString(),
        },
      ];
      const res = await http()
        .post(`${api}/sync-logs/${failedRunId}/retry`)
        .set(bearer(admin))
        .set('Idempotency-Key', `retry-admin-${sfx}`)
        .expect(202);
      expect(res.body).toMatchObject({ retryOfId: failedRunId, trigger: 'RETRY' });
      expect(res.body.status).toBe('OK'); // queued for now: ran inline
      expect(
        (await prisma.client.findUniqueOrThrow({ where: { id: clientId } })).outstandingPaise,
      ).toBe(5_000n);
      const again = await http()
        .post(`${api}/sync-logs/${res.body.id}/retry`)
        .set(bearer(admin))
        .set('Idempotency-Key', `retry-ok-${sfx}`)
        .expect(409);
      expect(again.body.code).toBe('LEGACY_SYNC_NOT_RETRYABLE');
      const logs = await http()
        .get(`${api}/sync-logs?status=FAILED&entity=outstanding`)
        .set(bearer(admin))
        .expect(200);
      expect(logs.body.data.some((l: { id: string }) => l.id === failedRunId)).toBe(true);
    });

    it('accepts a push from legacy per record, idempotently, and keeps unmapped fields out', async () => {
      const body = {
        items: [
          {
            externalId: `X-${sfx}`,
            clientCode,
            outstandingPaise: 7_000,
            asOf: new Date().toISOString(),
            profit: 99,
          },
          { clientCode: 'MISSING-ONE', outstandingPaise: 5 },
        ],
      };
      const r = await key(http().post(`${api}/sync/outstanding`))
        .set('Idempotency-Key', `push-${sfx}`)
        .send(body)
        .expect(200);
      expect(r.body).toMatchObject({ status: 'PARTIAL', accepted: 1, rejected: 1 });
      const r2 = await key(http().post(`${api}/sync/outstanding`))
        .set('Idempotency-Key', `push-${sfx}`)
        .send(body)
        .expect(200);
      expect(r2.body.runId).toBe(r.body.runId);
      await key(http().post(`${api}/sync/nonsense`))
        .send({ items: [] })
        .expect(404);
    });

    it('pushes placement outcomes and valid-token hashes to legacy, never a token', async () => {
      legacy.pushed.length = 0;
      for (const entity of ['valid_tokens', 'placements_outcome'] as const) {
        const run = await sync.createRun({
          entity,
          direction: 'OUTBOUND',
          mode: 'API',
          trigger: 'MANUAL',
          runKey: `e2e-push-${entity}-${sfx}`,
        });
        expect(await sync.execute(run.id, 1)).toBe('OK');
      }
      const vt = legacy.pushed.find((p) => p.entity === 'valid_tokens')!;
      expect(vt.auth).toBe(`Bearer ${OUT_KEY}`);
      expect(vt.body).toContain(sha256Token(openToken)!);
      expect(vt.body).not.toContain(openToken);
      expect(legacy.pushed.some((p) => p.entity === 'placements_outcome')).toBe(true);
    });
  });

  describe('file exchange fallback (ATOL-627, Clause 4.24)', () => {
    const out = (d: string, f = '') => join(exchange, d, f);

    beforeAll(() => {
      jest.spyOn(cfg, 'mode', 'get').mockReturnValue('file');
    });
    afterAll(() => jest.restoreAllMocks());

    it('writes the valid-token file with a checksum, hashes only', async () => {
      const run = await sync.createRun({
        entity: 'valid_tokens',
        direction: 'OUTBOUND',
        mode: 'FILE',
        trigger: 'MANUAL',
        runKey: `e2e-file-vt-${sfx}`,
      });
      expect(await sync.execute(run.id, 1)).toBe('OK');
      const log = await prisma.legacySyncLog.findUniqueOrThrow({ where: { id: run.id } });
      const body = await fs.readFile(out('outbound', log.fileName!), 'utf8');
      expect(body.split('\n')[0]).toBe(
        'token_sha256,token_hint,placement_no,route,vehicle_type,vendor_code,vehicle_reg_no,driver_mobile,qty,status,expires_at',
      );
      expect(body).toContain(sha256Token(openToken)!);
      expect(body).not.toContain(openToken);
      const sum = await fs.readFile(out('outbound', `${log.fileName}.sha256`), 'utf8');
      expect(sum.split(/\s+/)[0]).toBe(createHash('sha256').update(body).digest('hex'));
    });

    it('round trip: legacy sample files are validated, good rows applied, bad rows listed', async () => {
      await fs.mkdir(out('inbound'), { recursive: true });
      // the legacy side reports the entry it made for token 2 (hash from our export), plus an unknown hash
      const t2 = (
        await prisma.placementToken.findMany({ where: { placementId, status: 'ISSUED' } })
      )[0]!;
      const files: Record<string, string> = {
        [`outstanding_${sfx}_a.csv`]: `external_id,client_code,gstin,outstanding_paise,as_of\nX-${sfx},${clientCode},,250000,${new Date().toISOString()}\nX-bad,ZZ-UNKNOWN,,100,\n`,
        [`consumed_tokens_${sfx}_b.csv`]: `token_sha256,legacy_ref,consumed_at\n${t2.tokenSha256},LEG-2002,${new Date().toISOString()}\n${'0'.repeat(64)},LEG-0,\n`,
        [`customers_${sfx}_c.csv`]: `name,gstin\nMissing header,\n`, // no external_id column: whole file invalid
      };
      for (const [name, body] of Object.entries(files))
        await fs.writeFile(out('inbound', name), body);
      // a file whose checksum does not match its sidecar is rejected unread
      const badName = `outstanding_${sfx}_d.csv`;
      await fs.writeFile(out('inbound', badName), files[`outstanding_${sfx}_a.csv`]!);
      await fs.writeFile(out('inbound', `${badName}.sha256`), `${'a'.repeat(64)}  ${badName}\n`);

      const tick = await sync.tick();
      expect(tick.queued).toBeGreaterThanOrEqual(4);
      const runs = await prisma.legacySyncLog.findMany({
        where: { mode: 'FILE', direction: 'INBOUND', fileName: { contains: sfx } },
      });
      expect(runs).toHaveLength(4);
      const status: Record<string, string> = Object.fromEntries(
        (
          await prisma.legacySyncLog.findMany({
            where: { id: { in: runs.map((r) => r.id) } },
          })
        ).map((r) => [r.fileName!, r.status]),
      );
      expect(status[`outstanding_${sfx}_a.csv`]).toBe('PARTIAL');
      expect(status[`consumed_tokens_${sfx}_b.csv`]).toBe('PARTIAL');
      expect(status[`customers_${sfx}_c.csv`]).toBe('FAILED');
      expect(status[badName]).toBe('FAILED');

      expect(
        (await prisma.client.findUniqueOrThrow({ where: { id: clientId } })).outstandingPaise,
      ).toBe(250_000n);
      expect(await prisma.placementToken.findUniqueOrThrow({ where: { id: t2.id } })).toMatchObject(
        {
          status: 'CONSUMED',
          legacyRef: 'LEG-2002',
        },
      );
      expect(await fs.readdir(out('processed'))).toEqual(
        expect.arrayContaining([`outstanding_${sfx}_a.csv`, `consumed_tokens_${sfx}_b.csv`]),
      );
      const rejected = await fs.readdir(out('rejected'));
      expect(rejected).toEqual(
        expect.arrayContaining([
          `customers_${sfx}_c.csv`,
          badName,
          `outstanding_${sfx}_a.csv.errors.csv`,
        ]),
      );
      expect(
        await fs.readFile(out('rejected', `outstanding_${sfx}_a.csv.errors.csv`), 'utf8'),
      ).toContain('CLIENT_NOT_FOUND');
      // the next beat does not pick the same files up again, and a repeated tick queues nothing new
      expect((await sync.tick()).queued).toBe(0);
    });

    it('lets legacy drop a CSV through the API; admin retry re-runs a rejected file', async () => {
      const body = `external_id,client_code,gstin,outstanding_paise,as_of\nX-${sfx},${clientCode},,300000,${new Date().toISOString()}\n`;
      timersSchedule.mockResolvedValueOnce(true); // leave the dropped file in the inbox
      const res = await key(http().post(`${api}/files?entity=outstanding`))
        .attach('file', Buffer.from(body), { filename: 'x.csv', contentType: 'text/csv' })
        .expect(202);
      expect(await fs.readdir(out('inbound'))).toContain(res.body.fileName);
      await key(http().post(`${api}/files?entity=outstanding`))
        .attach('file', Buffer.from([0x50, 0x4b, 0x03, 0x04, 0, 1, 2]), { filename: 'x.xlsx' })
        .expect(422);

      const failed = await prisma.legacySyncLog.findFirstOrThrow({
        where: { fileName: `customers_${sfx}_c.csv`, status: 'FAILED' },
      });
      // the sender fixes the file after it was rejected
      await fs.writeFile(
        out('rejected', failed.fileName!),
        `external_id,client_code,gstin,name\nX-C-${sfx},,,Fixed Client ${sfx}\n`,
      );
      const retry = await http()
        .post(`${api}/sync-logs/${failed.id}/retry`)
        .set(bearer(admin))
        .set('Idempotency-Key', `retry-file-${sfx}`)
        .expect(202);
      expect(retry.body.status).toBe('OK');
      const made = await prisma.legacyExternalRef.findUniqueOrThrow({
        where: { entity_externalId: { entity: 'customers', externalId: `X-C-${sfx}` } },
      });
      await prisma.legacyExternalRef.delete({ where: { id: made.id } });
      await prisma.client.delete({ where: { id: made.localId } });
    });
  });

  describe('integration off', () => {
    it('does not exist for the legacy caller and issues no tokens', async () => {
      jest.restoreAllMocks();
      jest.spyOn(cfg, 'mode', 'get').mockReturnValue('off');
      const r = await key(http().post(`${api}/tokens/validate`))
        .send({ token: issued })
        .expect(404);
      expect(r.body.code).toBe('NOT_FOUND');
      expect(await tokens.issueForPlacement(placementId)).toBe(0);
      expect((await sync.tick()).queued).toBe(0);
      jest.restoreAllMocks();
    });
  });
});
