import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import request from 'supertest';
import { groupOfKey } from '../src/common/field-mask/field-groups';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { Session, bearer, createApp } from './helpers';
import { SPECS, Spec } from './idor/expectations';
import { Fixtures, Side, buildFixtures, cleanupFixtures } from './idor/fixtures';
import { PUBLIC_ROUTES } from './idor/public-routes';
import { RouteInfo, enumerateRoutes } from './idor/routes';

/**
 * ATOL-641: permission and IDOR suite over every registered route (doc 06 s5 A01, doc 04 section "Security").
 * Routes come from `enumerateRoutes` (runtime metadata), so a route added tomorrow is covered, or this suite fails.
 *
 * Every failure is collected and reported together so one run shows the whole picture.
 */
jest.setTimeout(900_000);

const NIL = '00000000-0000-4000-8000-000000000000';

describe('Permission and IDOR suite (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let fx: Fixtures;
  let routes: RouteInfo[];

  const specFor = (r: RouteInfo): Spec | undefined => {
    const rel = r.path.replace('/api/v1', '');
    return SPECS[`${r.method} ${rel}`] ?? SPECS[rel];
  };
  const isPublic = (r: RouteInfo) => r.isPublic;

  const fill = (path: string, values: Record<string, string>) =>
    path.replace(/:(\w+)/g, (_, k: string) => encodeURIComponent(values[k] ?? NIL));

  const send = async (
    s: Session | null,
    r: RouteInfo,
    values: Record<string, string>,
    opts: { body?: object; query?: Record<string, string>; headers?: Record<string, string> } = {},
  ) => {
    const base = request(app.getHttpServer());
    const url = fill(r.path, values);
    const m = r.method.toLowerCase() as 'get' | 'post' | 'put' | 'patch' | 'delete';
    let req = base[m](url);
    if (s) req = req.set(bearer(s));
    if (r.method !== 'GET') req = req.set('Idempotency-Key', randomUUID());
    for (const [k, v] of Object.entries(opts.headers ?? {})) req = req.set(k, v);
    if (opts.query) req = req.query(opts.query);
    if (r.method !== 'GET' && r.method !== 'DELETE') req = req.send(opts.body ?? {});
    // the local DB relay drops connections now and then
    let res = await req;
    for (let i = 0; i < 3 && res.status === 500; i++) {
      await new Promise((r2) => setTimeout(r2, 2000));
      res = await send0(s, r, url, opts);
    }
    return res;
  };
  const send0 = (
    s: Session | null,
    r: RouteInfo,
    url: string,
    opts: { body?: object; query?: Record<string, string>; headers?: Record<string, string> },
  ) => {
    const m = r.method.toLowerCase() as 'get' | 'post' | 'put' | 'patch' | 'delete';
    let req = request(app.getHttpServer())[m](url);
    if (s) req = req.set(bearer(s));
    if (r.method !== 'GET') req = req.set('Idempotency-Key', randomUUID());
    if (opts.query) req = req.query(opts.query);
    if (r.method !== 'GET' && r.method !== 'DELETE') req = req.send(opts.body ?? {});
    return req;
  };

  const valuesFor = (spec: Spec, s: Side, other?: Side): Record<string, string> => {
    const out: Record<string, string> = {};
    let first = true;
    for (const [k, ref] of Object.entries(spec.p)) {
      if (ref.startsWith('=')) out[k] = ref.slice(1);
      else {
        // `other` supplies every entity parameter after the first (cross-parent combination)
        out[k] = String((first || !other ? s : other)[ref as keyof Side]);
        first = false;
      }
    }
    return out;
  };

  // ---- database snapshot: one statement over every row an out-of-scope write must not touch ----
  const tableOf = (model: string): string => {
    const name = model.charAt(0).toUpperCase() + model.slice(1);
    const m = Prisma.dmmf.datamodel.models.find((x) => x.name === name);
    if (!m) throw new Error(`unknown model ${model}`);
    return m.dbName ?? m.name;
  };
  async function snapshot(): Promise<string> {
    const byTable = new Map<string, string[]>();
    for (const [model, id] of fx.rows) {
      const t = tableOf(model);
      byTable.set(t, [...(byTable.get(t) ?? []), id]);
    }
    const parts = [...byTable.entries()].map(
      ([t, ids]) =>
        `SELECT '${t}:' || x.id::text AS k, md5(x::text) AS v FROM "${t}" x WHERE x.id IN (${ids.map((i) => `'${i}'`).join(',')})`,
    );
    const branches = [fx.A.branchId, fx.B.branchId].map((b) => `'${b}'`).join(',');
    const entityIds = fx.rows.map(([, id]) => `'${id}'`).join(',');
    const counts = [
      ['enquiries', 'branch_id'],
      ['placements', 'branch_id'],
      ['tasks', 'branch_id'],
      ['messages', 'branch_id'],
      ['wa_conversations', 'branch_id'],
      ['announcements', 'branch_id'],
      ['documents', 'branch_id'],
    ].map(
      ([t, c]) =>
        `SELECT 'count:${t}' AS k, count(*)::text AS v FROM "${t}" WHERE ${c} IN (${branches})`,
    );
    const extra = [
      `SELECT 'count:audit' AS k, count(*)::text AS v FROM audit_log WHERE entity_id IN (${entityIds})`,
      `SELECT 'count:quotes' AS k, count(*)::text AS v FROM quotes WHERE placement_id IN ('${fx.A.placementId}','${fx.B.placementId}') OR enquiry_id IN ('${fx.A.enquiryId}','${fx.B.enquiryId}')`,
      `SELECT 'count:recipients' AS k, count(*)::text AS v FROM requirement_recipients WHERE placement_id IN ('${fx.A.placementId}','${fx.B.placementId}') OR enquiry_id IN ('${fx.A.enquiryId}','${fx.B.enquiryId}')`,
      `SELECT 'count:vendor_children' AS k, (SELECT count(*) FROM vendor_contacts WHERE vendor_id IN ('${fx.A.vendorId}','${fx.B.vendorId}'))::text AS v`,
      `SELECT 'count:users' AS k, (SELECT count(*) FROM user_roles WHERE user_id IN (${fx.createdUserIds.map((i) => `'${i}'`).join(',')}))::text AS v`,
    ];
    const rows = await retry(() =>
      prisma.$queryRawUnsafe<{ k: string; v: string }[]>(
        [...parts, ...counts, ...extra].join(' UNION ALL ') + ' ORDER BY k',
      ),
    );
    return rows.map((r) => `${r.k}=${r.v}`).join('\n');
  }
  const retry = async <T>(fn: () => Promise<T>): Promise<T> => {
    for (let i = 1; ; i++) {
      try {
        return await fn();
      } catch (e) {
        if (i >= 6 || !/P1001|P1002|ECONNRESET|Can't reach|Connection/.test(String(e))) throw e;
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
  };

  /** Rows that differ between two snapshots, for the failure message. */
  const diff = (a: string, b: string): string =>
    b
      .split('\n')
      .filter((l) => !a.split('\n').includes(l))
      .slice(0, 4)
      .join('; ');

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    routes = enumerateRoutes(app);
    fx = await retry(() => buildFixtures(app));
  }, 600_000);

  afterAll(async () => {
    if (fx) await cleanupFixtures(app, fx);
    await app?.close();
  });

  /** GET with a few retries on 5xx: the local Docker port relay drops connections now and then. */
  const getRetry = async (s: Session, path: string) => {
    let res = await request(app.getHttpServer()).get(`/api/v1${path}`).set(bearer(s));
    for (let i = 0; i < 4 && res.status >= 500; i++) {
      await new Promise((r) => setTimeout(r, 2500));
      res = await request(app.getHttpServer()).get(`/api/v1${path}`).set(bearer(s));
    }
    return res;
  };

  const brief = (res: request.Response) =>
    `${res.status} ${String(res.body?.code ?? res.body?.title ?? '')} ${JSON.stringify(res.body?.errors ?? res.body?.detail ?? '').slice(0, 160)}`;

  // ------------------------------------------------------------------------------------------------
  it('route inventory: every route is classified, and every :param route has an IDOR expectation', () => {
    const problems: string[] = [];
    expect(routes.length).toBeGreaterThan(300);
    const seen = new Set<string>();
    for (const r of routes) {
      if (!r.isPublic && !r.authenticated && !r.vendorOnly && !r.staffOnly && !r.permissions.length)
        problems.push(`no access metadata (deny-by-default): ${r.key}`);
      if (isPublic(r)) {
        if (!PUBLIC_ROUTES[r.key])
          problems.push(`public route without an entry in public-routes.ts: ${r.key}`);
        continue;
      }
      if (r.params.length) {
        const spec = specFor(r);
        if (!spec) {
          problems.push(`route with path parameters has no entry in expectations.ts: ${r.key}`);
          continue;
        }
        seen.add(`${r.method} ${r.path.replace('/api/v1', '')}`);
        seen.add(r.path.replace('/api/v1', ''));
        const need = new Set(r.params);
        const have = new Set(Object.keys(spec.p));
        // shared reference data may omit its parameters (any id behaves the same); everything else must map each one
        if (spec.mode !== 'shared')
          for (const n of need)
            if (!have.has(n)) problems.push(`${r.key}: spec lacks parameter :${n}`);
        for (const n of have)
          if (!need.has(n)) problems.push(`${r.key}: spec has unknown parameter :${n}`);
        if (spec.mode === 'shared' && !spec.why)
          problems.push(`${r.key}: shared route needs a justification`);
      }
    }
    for (const k of Object.keys(PUBLIC_ROUTES))
      if (!routes.some((r) => r.key === k)) problems.push(`stale public-routes entry: ${k}`);
    for (const k of Object.keys(SPECS))
      if (!seen.has(k)) problems.push(`stale expectations entry (no such route): ${k}`);
    expect(problems).toEqual([]);
  });

  // ------------------------------------------------------------------------------------------------
  it('anonymous callers get 401 on every non-public route', async () => {
    const bad: string[] = [];
    for (const r of routes.filter((x) => !isPublic(x))) {
      const res = await send(null, r, {});
      if (res.status !== 401) bad.push(`${r.key} -> ${brief(res)}`);
    }
    expect(bad).toEqual([]);
  });

  it('a malformed or foreign-signed token gets 401', async () => {
    const r = routes.find((x) => x.key === 'GET /api/v1/me') as RouteInfo;
    for (const token of ['garbage', 'a.b.c', `${fx.probeA.accessToken.slice(0, -4)}AAAA`]) {
      const res = await request(app.getHttpServer())
        .get(r.path)
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(401);
    }
  });

  it('a user with no permission gets 403 on every permission-gated route; staff/partner crossover is 403', async () => {
    const bad: string[] = [];
    for (const r of routes.filter((x) => !isPublic(x))) {
      const spec = specFor(r);
      const values = spec ? valuesFor(spec, fx.A) : {};
      const gated = r.permissions.length > 0;
      if (gated) {
        const res = await send(fx.noPerm, r, values);
        if (res.status !== 403) bad.push(`no-permission user: ${r.key} -> ${brief(res)}`);
      }
      if (gated || r.staffOnly) {
        const res = await send(fx.vendorA, r, values);
        if (res.status !== 403) bad.push(`partner on staff route: ${r.key} -> ${brief(res)}`);
      }
      if (r.vendorOnly) {
        const res = await send(fx.probeA, r, values);
        if (res.status !== 403) bad.push(`staff on partner route: ${r.key} -> ${brief(res)}`);
      }
    }
    expect(bad).toEqual([]);
  });

  // ------------------------------------------------------------------------------------------------
  it('public routes reject credential-less callers (random tokens, bad signatures, no API key)', async () => {
    const bad: string[] = [];
    for (const r of routes.filter(isPublic)) {
      const p = PUBLIC_ROUTES[r.key];
      if (!p) continue;
      const res = await send(null, r, p.path ?? {}, {
        body: p.body,
        query: p.query,
        headers: p.headers,
      });
      if (!p.expect.includes(res.status))
        bad.push(`${r.key} expected ${p.expect.join('/')} got ${brief(res)}`);
      else if (p.location && !p.location.test(String(res.headers['location'] ?? '')))
        bad.push(`${r.key} redirected to ${String(res.headers['location'])}`);
    }
    expect(bad).toEqual([]);
  });

  // ------------------------------------------------------------------------------------------------
  it('staff out of scope get 404 on every :id route (and nothing changes in the database)', async () => {
    const bad: string[] = [];
    const checked: string[] = [];
    const scoped = routes.filter(
      (r) => !isPublic(r) && r.params.length && specFor(r)?.mode === 'scoped',
    );
    for (const r of scoped) {
      const spec = specFor(r) as Spec;
      const body = spec.body?.(fx, fx.A) ?? {};
      const query = spec.query;
      // 1. staff of the other branch, holding every permission
      const before = await snapshot();
      const res = await send(spec.as === 'bmB' ? fx.bmB : fx.probeB, r, valuesFor(spec, fx.A), {
        body,
        query,
      });
      const after = await snapshot();
      checked.push(r.key);
      if (res.status !== 404 && !spec.alsoOk?.includes(res.status))
        bad.push(`out-of-scope staff: ${r.key} expected 404 got ${brief(res)}`);
      if (before !== after)
        bad.push(`out-of-scope staff CHANGED DATA: ${r.key} (${diff(before, after)})`);

      // 2. a partner session on a staff-or-any route must not reach the record either
      if (!r.vendorOnly) {
        const resV = await send(fx.vendorB, r, valuesFor(spec, fx.A), { body, query });
        if (![403, 404].includes(resV.status))
          bad.push(`partner on staff record: ${r.key} expected 403/404 got ${brief(resV)}`);
      }

      // 3. foreign child under my own parent (A parent, B child) must be 404
      const entityParams = Object.values(spec.p).filter((v) => !v.startsWith('='));
      if (!spec.noCross && entityParams.length > 1) {
        const b2 = await snapshot();
        const resX = await send(fx.probeA, r, valuesFor(spec, fx.A, fx.B), { body, query });
        const a2 = await snapshot();
        if (resX.status !== 404)
          bad.push(`cross-parent child: ${r.key} expected 404 got ${brief(resX)}`);
        if (b2 !== a2) bad.push(`cross-parent child CHANGED DATA: ${r.key} (${diff(b2, a2)})`);
      }

      // 4. positive control: the in-scope caller really reaches the record (so the 404 above means something)
      if (r.method === 'GET' && spec.positive !== false) {
        const resP = await send(fx.probeA, r, valuesFor(spec, fx.A), { body, query });
        if ([401, 403, 404].includes(resP.status))
          bad.push(
            `positive control failed (fixture or route mismatch): ${r.key} -> ${brief(resP)}`,
          );
      }
    }
    expect(checked.length).toBeGreaterThan(100);
    expect(bad).toEqual([]);
  });

  it("partners get 404 on another vendor's records", async () => {
    const bad: string[] = [];
    const vendorRoutes = routes.filter((r) => !isPublic(r) && r.vendorOnly && r.params.length);
    expect(vendorRoutes.length).toBeGreaterThan(3);
    for (const r of vendorRoutes) {
      const spec = specFor(r) as Spec;
      const body = spec.body?.(fx, fx.A) ?? {};
      const before = await snapshot();
      const res = await send(fx.vendorB, r, valuesFor(spec, fx.A), { body, query: spec.query });
      const after = await snapshot();
      if (res.status !== 404) bad.push(`other vendor: ${r.key} expected 404 got ${brief(res)}`);
      if (before !== after)
        bad.push(`other vendor CHANGED DATA: ${r.key} (${diff(before, after)})`);
      if (r.method === 'GET') {
        const ok = await send(fx.vendorA, r, valuesFor(spec, fx.A), { query: spec.query });
        if ([401, 403, 404].includes(ok.status))
          bad.push(`vendor positive control failed: ${r.key} -> ${brief(ok)}`);
      }
    }
    expect(bad).toEqual([]);
  });

  // ------------------------------------------------------------------------------------------------
  it("list endpoints of the other branch never contain this branch's records", async () => {
    const A = fx.A;
    const ids = Object.entries(A)
      .filter(([k, v]) => /Id$|Number$/.test(k) && typeof v === 'string' && v.length > 8)
      .map(([, v]) => v as string);
    const lists = [
      '/enquiries',
      '/placements',
      '/tasks',
      '/follow-ups',
      '/vendors',
      '/drivers',
      '/vehicles',
      '/blacklist',
      '/messages',
      '/wa/conversations',
      '/email/threads',
      '/documents',
      '/announcements',
      '/audit',
      '/employees',
      '/branches',
      '/imports',
      '/report-schedules',
      '/me/notifications',
      '/me/devices',
      '/escalations',
    ];
    const bad: string[] = [];
    for (const path of lists) {
      const res = await getRetry(fx.probeB, path);
      if (res.status !== 200) {
        bad.push(`${path} -> ${brief(res)}`);
        continue;
      }
      const txt = JSON.stringify(res.body);
      // branch B's own caller owns no record of A; A's branch id may legitimately appear in shared catalogues (branches list is scoped too)
      const hit = ids.filter((id) => txt.includes(id));
      if (hit.length) bad.push(`${path} leaks ${hit.length} of branch A's ids (first: ${hit[0]})`);
    }
    expect(bad).toEqual([]);
  });

  it('AI request feedback: only the requesting user (or an AI administrator) may report on a request', async () => {
    const path = `/api/v1/ai/requests/${fx.A.aiRequestId}/outcome`;
    const before = await prisma.aiRequest.findUniqueOrThrow({ where: { id: fx.A.aiRequestId } });
    const other = await request(app.getHttpServer())
      .post(path)
      .set(bearer(fx.ops))
      .set('Idempotency-Key', randomUUID())
      .send({ outcome: 'REJECTED' });
    expect(other.status).toBe(404);
    const after = await prisma.aiRequest.findUniqueOrThrow({ where: { id: fx.A.aiRequestId } });
    expect(after.outcome).toBe(before.outcome);
    const own = await request(app.getHttpServer())
      .post(path)
      .set(bearer(fx.probeA))
      .set('Idempotency-Key', randomUUID())
      .send({ outcome: 'ACCEPTED' });
    expect(own.status).toBe(200);
  });

  // ------------------------------------------------------------------------------------------------
  /** Deep-scans a JSON payload for confidential keys the caller's field groups do not allow. */
  const leaks = (value: unknown, held: ReadonlySet<string>, path = '$'): string[] => {
    const out: string[] = [];
    if (Array.isArray(value)) value.forEach((v, i) => out.push(...leaks(v, held, `${path}[${i}]`)));
    else if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) {
        const g = groupOfKey(k);
        if ((g === 'client_rate' || g === 'margin' || g === 'outstanding') && !held.has(g))
          out.push(`${path}.${k}`);
        out.push(...leaks(v, held, `${path}.${k}`));
      }
    }
    return out;
  };
  const groupsOf = async (s: Session): Promise<Set<string>> => {
    const rows = await prisma.roleFieldGroup.findMany({
      where: { role: { userRoles: { some: { userId: s.user.id } } } },
      select: { fieldGroup: { select: { code: true } } },
    });
    return new Set(rows.map((r) => r.fieldGroup.code));
  };

  it('confidential fields (client rate, margin, outstanding) are absent from detail responses for roles without the group', async () => {
    const A = fx.A;
    const details = [
      `/placements/${A.placementId}`,
      `/placements/by-number/${A.placementNumber}`,
      `/placements/${A.placementId}/timeline`,
      `/placements/${A.placementId}/quotes`,
      `/placements/${A.placementId}/allocations`,
      `/enquiries/${A.enquiryId}`,
      `/enquiries/by-number/${A.enquiryNumber}`,
      `/enquiries/${A.enquiryId}/timeline`,
      `/enquiries/${A.enquiryId}/quotes`,
      `/quotes/${A.quoteId}`,
      `/clients/${A.clientId}`,
      `/clients/${A.clientId}/contacts`,
      `/tasks/${A.taskId}`,
      `/follow-ups/${A.followUpId}`,
      `/email/threads/${A.emailThreadId}`,
      `/wa/conversations/${A.waConversationId}`,
      `/vendors/${A.vendorId}`,
      `/audit/${A.auditId}`,
    ];
    const get = getRetry;
    const bad: string[] = [];
    let probeSawClientRate = false;
    let probeSawOutstanding = false;
    for (const who of [
      ['ops', fx.ops],
      ['mkt', fx.mkt],
      ['fin', fx.fin],
      ['probe', fx.probeA],
    ] as [string, Session][]) {
      const held = await groupsOf(who[1]);
      for (const p of details) {
        const res = await get(who[1], p);
        if (res.status >= 500) bad.push(`${who[0]} ${p} -> ${res.status}`);
        if (res.status !== 200) continue;
        const l = leaks(res.body, held);
        if (l.length)
          bad.push(
            `${who[0]} (groups: ${[...held].join(',') || 'none'}) ${p} leaks ${l.join(', ')}`,
          );
        if (who[0] === 'probe') {
          const txt = JSON.stringify(res.body);
          if (/clientRatePaise/.test(txt)) probeSawClientRate = true;
          if (/outstanding/i.test(txt)) probeSawOutstanding = true;
        }
      }
    }
    // the masking assertions above only mean something if the data exists for a role that may see it
    expect(probeSawClientRate).toBe(true);
    expect(probeSawOutstanding).toBe(true);
    expect(bad).toEqual([]);
    // the roles under test must really lack the groups
    expect([...(await groupsOf(fx.ops))]).not.toContain('client_rate');
    expect([...(await groupsOf(fx.ops))]).not.toContain('margin');
  });

  it("partners never see client rates, internal remarks or other vendors' data", async () => {
    const A = fx.A;
    const get = getRetry;
    const paths = [
      `/vendor/requirements`,
      `/vendor/requirements/placement/${A.placementId}`,
      `/vendor/quotes`,
      `/vendor/quotes/${A.quoteId}`,
      `/vendor/quotes/for/placement/${A.placementId}`,
      `/me`,
    ];
    const bad: string[] = [];
    for (const p of paths) {
      const res = await get(fx.vendorA, p);
      if (res.status >= 500) bad.push(`${p} -> ${res.status}`);
      if (res.status !== 200) continue;
      const txt = JSON.stringify(res.body, (_k, v) => (typeof v === 'bigint' ? v.toString() : v));
      const l = leaks(res.body, new Set());
      if (l.length) bad.push(`${p} leaks ${l.join(', ')}`);
      if (/internal [AB]/.test(txt)) bad.push(`${p} leaks internal remarks`);
      if (txt.includes(fx.B.vendorId) || txt.includes(`IDOR vendor B`))
        bad.push(`${p} contains the other vendor`);
      if (/5500000|4500000/.test(txt)) bad.push(`${p} contains the client rate value`);
    }
    expect(bad).toEqual([]);
  });
});
