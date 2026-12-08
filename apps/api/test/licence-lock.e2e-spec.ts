import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/common/prisma/prisma.service';
import { ADMIN, createApp, login } from './helpers';
import { callAs } from './perm-staff';

const MD = { identifier: 'md@atol.local', password: 'Demo@12345' };

const ask = (on: boolean) => ({
  vendorSuggest: false,
  ask: on,
  promises: false,
  rateOutlook: false,
});

/**
 * D-96: the licence lock is the same on every route. A switch of a phase that is not enabled on this deployment
 * (`LICENSED_PHASES`) cannot be turned on through the flags route, the settings routes or a change request; turning it
 * off, leaving it unchanged and resetting to an off default always work.
 */
describe('Licence lock on every write path (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: ReturnType<typeof callAs>;
  let md: ReturnType<typeof callAs>;
  const requestIds: string[] = [];
  const prevPhases = process.env['LICENSED_PHASES'];
  const phases = (v: string) => {
    process.env['LICENSED_PHASES'] = v;
  };

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    admin = callAs(app, await login(app, ADMIN));
    md = callAs(app, await login(app, MD));
    phases('1');
  });
  afterAll(async () => {
    phases('1,2,3');
    await admin.del('/settings/ai.extras').catch(() => undefined);
    await admin.del('/settings/sms.fallback').catch(() => undefined);
    await admin.del('/settings/analytics.trendAlerts').catch(() => undefined);
    await prisma.auditLog
      .deleteMany({ where: { entityId: { in: requestIds } } })
      .catch(() => undefined);
    await prisma.approvalRequest
      .deleteMany({ where: { id: { in: requestIds } } })
      .catch(() => undefined);
    if (prevPhases === undefined) delete process.env['LICENSED_PHASES'];
    else process.env['LICENSED_PHASES'] = prevPhases;
    await app.close();
  });

  it('flags route: on is refused, off is allowed, the list shows the phases', async () => {
    const list = (await admin.get('/feature-flags').expect(200)).body as {
      data: { id: string; locked: boolean }[];
      meta: { licensedPhases: number[] };
    };
    expect(list.meta.licensedPhases).toEqual([1]);
    expect(list.data.find((f) => f.id === 'aiAsk')?.locked).toBe(true);
    const on = await admin.patch('/feature-flags/aiAsk').send({ enabled: true }).expect(403);
    expect(on.body.code).toBe('FLAG_NOT_LICENSED');
    await admin.patch('/feature-flags/aiAsk').send({ enabled: false }).expect(200);
  });

  it('PATCH /settings/:key: on refused, off allowed, other fields allowed while the switch stays', async () => {
    const refused = await admin
      .patch('/settings/ai.extras')
      .send({ value: ask(true), reason: 'try' })
      .expect(403);
    expect(refused.body.code).toBe('FLAG_NOT_LICENSED');
    await admin
      .patch('/settings/ai.extras')
      .send({ value: ask(false) })
      .expect(200);
    // sms.fallback is on by default: editing its other field leaves the switch where it is
    await admin
      .patch('/settings/sms.fallback')
      .send({ value: { enabled: true, costPaisePerPart: 25 } })
      .expect(200);
    // off, then the same edit with the switch off is allowed, and back on is refused
    await admin
      .patch('/settings/sms.fallback')
      .send({ value: { enabled: false, costPaisePerPart: 25 } })
      .expect(200);
    await admin
      .patch('/settings/sms.fallback')
      .send({ value: { enabled: false, costPaisePerPart: 30 } })
      .expect(200);
    const again = await admin
      .patch('/settings/sms.fallback')
      .send({ value: { enabled: true, costPaisePerPart: 30 } })
      .expect(403);
    expect(again.body.code).toBe('FLAG_NOT_LICENSED');
    expect(
      (
        (await admin.get('/settings/sms.fallback').expect(200)).body as {
          value: { enabled: boolean };
        }
      ).value.enabled,
    ).toBe(false);
  });

  it('DELETE /settings/:key: refused only when the default has the switch on', async () => {
    const refused = await admin.del('/settings/sms.fallback').expect(403);
    expect(refused.body.code).toBe('FLAG_NOT_LICENSED');
    // the stored value is untouched by the refusal
    expect(
      (
        (await admin.get('/settings/sms.fallback').expect(200)).body as {
          value: { enabled: boolean };
        }
      ).value.enabled,
    ).toBe(false);
    await admin.del('/settings/ai.extras').expect(200);
  });

  it('what is already on stays on and can still be edited (nothing stored is touched)', async () => {
    phases('1,2,3');
    await admin
      .patch('/settings/ai.extras')
      .send({ value: ask(true) })
      .expect(200);
    phases('1');
    await admin
      .patch('/settings/ai.extras')
      .send({ value: ask(true) })
      .expect(200);
    expect((await admin.get('/settings/ai.extras').expect(200)).body.value.ask).toBe(true);
    await admin
      .patch('/settings/ai.extras')
      .send({ value: ask(false) })
      .expect(200);
  });

  it('PUT /ai/settings is unaffected by the lock for its own keys (no Phase 2 switch lives there)', async () => {
    await admin.put('/ai/settings').send({ alertPercent: 80, reason: 'lock check' }).expect(200);
  });

  it('SETTING change request: refused at submit and stale at approval', async () => {
    const refused = await md
      .post('/change-requests')
      .send({
        kind: 'SETTING',
        payload: { key: 'ai.extras', value: ask(true) },
        reason: 'Switch the ask feature on',
      })
      .expect(403);
    expect(refused.body.code).toBe('FLAG_NOT_LICENSED');

    // sent while the phase is enabled, decided after it no longer is
    phases('1,2,3');
    const sent = await md
      .post('/change-requests')
      .send({
        kind: 'SETTING',
        payload: { key: 'ai.extras', value: ask(true) },
        reason: 'Switch the ask feature on',
      })
      .expect(201);
    requestIds.push(sent.body.id);
    phases('1');
    const item = (
      (await admin.get('/approvals/pending?type=CHANGE_REQUEST').expect(200)).body.data as {
        entityId: string;
        detail: { stale?: string };
      }[]
    ).find((i) => i.entityId === sent.body.id);
    expect(item?.detail.stale).toBe('FLAG_NOT_LICENSED');
    const decided = await admin.post(`/approvals/${sent.body.id}/approve`).send({}).expect(403);
    expect(decided.body.code).toBe('FLAG_NOT_LICENSED');
    expect((await admin.get('/settings/ai.extras').expect(200)).body.value.ask).toBe(false);
    await admin
      .post(`/approvals/${sent.body.id}/reject`)
      .send({ note: 'Not enabled here' })
      .expect(200);
  });

  it('SETTING_RESET change request: refused when the default is on, allowed otherwise', async () => {
    phases('1,2,3');
    await admin
      .patch('/settings/sms.fallback')
      .send({ value: { enabled: false, costPaisePerPart: 20 } })
      .expect(200);
    phases('1');
    const refused = await md
      .post('/change-requests')
      .send({
        kind: 'SETTING_RESET',
        payload: { op: 'SETTING_RESET', body: { key: 'sms.fallback' } },
        reason: 'Back to the default',
      })
      .expect(403);
    expect(refused.body.code).toBe('FLAG_NOT_LICENSED');
  });

  it('AI_SETTINGS and TREND_ALERTS requests follow the same rule', async () => {
    phases('1,2,3');
    const live = (await md.get('/analytics/trend-alerts/config').expect(200)).body as Record<
      string,
      unknown
    >;
    const trend = { ...live, enabled: false };
    await admin.put('/analytics/trend-alerts/config').send(trend).expect(200); // off is always allowed
    phases('1');
    const refused = await md
      .post('/change-requests')
      .send({
        kind: 'TREND_ALERTS',
        payload: { op: 'TREND_CONFIG', body: { ...trend, enabled: true } },
        reason: 'Switch the alerts on',
      })
      .expect(403);
    expect(refused.body.code).toBe('FLAG_NOT_LICENSED');
    const direct = await md
      .put('/analytics/trend-alerts/config')
      .send({ ...trend, enabled: true })
      .expect(403);
    expect(direct.body.params?.reason).toBe('APPROVAL_REQUIRED');
    // an AI settings request that does not touch a locked switch still goes through
    const ok = await md
      .post('/change-requests')
      .send({
        kind: 'AI_SETTINGS',
        payload: { values: { alertPercent: 75 } },
        reason: 'Alert a little earlier',
      })
      .expect(201);
    requestIds.push(ok.body.id);
    await admin.post(`/approvals/${ok.body.id}/reject`).send({ note: 'Just a check' }).expect(200);
  });
});
