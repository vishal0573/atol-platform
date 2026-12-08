import {
  assertResetLicensed,
  assertSwitchesLicensed,
  FEATURE_FLAGS,
  FLAG_CACHE_TTL_SEC,
  FLAG_SETTING_KEYS,
  licensedPhases,
} from './feature-flags.catalogue';
import { FeatureFlagsService } from './feature-flags.service';
import { SETTING_DEFS } from './settings.registry';
import { SettingsService, cacheTtlSec } from './settings.service';

/** In-memory Redis with a controllable clock: only what the settings cache uses. */
class FakeRedis {
  now = 0;
  dropDeletes = false;
  private store = new Map<string, { v: string; exp: number }>();
  readonly cache = {
    get: async (k: string) => {
      const e = this.store.get(k);
      return e && e.exp > this.now ? e.v : null;
    },
    set: async (k: string, v: string, _ex: string, ttl: number) => {
      this.store.set(k, { v, exp: this.now + ttl * 1000 });
    },
    del: async (k: string) => {
      if (!this.dropDeletes) this.store.delete(k);
    },
  };
}

function fakePrisma() {
  const rows: { id: string; key: string; scope: string; scopeId: string | null; value: unknown }[] =
    [];
  let n = 0;
  const api = {
    setting: {
      findFirst: async ({ where }: { where: { key: string } }) =>
        rows.find((r) => r.key === where.key) ?? null,
      findMany: async () => rows,
      update: async ({ where, data }: { where: { id: string }; data: { value: unknown } }) => {
        const r = rows.find((x) => x.id === where.id)!;
        r.value = data.value;
        return r;
      },
      create: async ({
        data,
      }: {
        data: { key: string; scope: string; scopeId: null; value: unknown };
      }) => {
        const r = { id: String(++n), ...data };
        rows.push(r);
        return r;
      },
    },
    branch: {},
    $transaction: async (fn: (tx: unknown) => unknown) => fn(api),
  };
  return api;
}

const actor = { id: 'u1' } as never;

function build() {
  const redis = new FakeRedis();
  const prisma = fakePrisma();
  const audit = { record: jest.fn().mockResolvedValue(undefined) };
  const node = () => new SettingsService(prisma as never, redis as never, audit as never);
  return { redis, prisma, audit, node };
}

describe('feature flag catalogue', () => {
  it('every flag points at a real boolean field of a registered setting', () => {
    for (const f of FEATURE_FLAGS) {
      const def = SETTING_DEFS.get(f.settingKey);
      expect({ id: f.id, ok: !!def }).toEqual({ id: f.id, ok: true });
      const d = def!.default as unknown;
      const v = f.field ? (d as Record<string, unknown>)[f.field] : d;
      expect({ id: f.id, t: typeof v }).toEqual({ id: f.id, t: 'boolean' });
      expect(def!.scopes).toContain('GLOBAL');
    }
    expect(new Set(FEATURE_FLAGS.map((f) => f.id)).size).toBe(FEATURE_FLAGS.length);
  });

  it('Phase 2 features are listed with their phase', () => {
    const phase = (id: string) => FEATURE_FLAGS.find((f) => f.id === id)?.phase;
    expect(phase('smsFallback')).toBe(2);
    expect(phase('aiAsk')).toBe(2);
    expect(phase('ownFleetFirst')).toBe(1);
  });
});

describe('a flag change reaches every node within 5 seconds (US-M16-10 AC1)', () => {
  it('flag settings are cached for at most 5 seconds, other settings for 60', () => {
    expect(FLAG_CACHE_TTL_SEC).toBeLessThanOrEqual(5);
    for (const k of FLAG_SETTING_KEYS) expect(cacheTtlSec(k)).toBeLessThanOrEqual(5);
    expect(cacheTtlSec('quote.maxRatePaise')).toBe(60);
  });

  it('another node sees the new value at once through the shared cache', async () => {
    const { node } = build();
    const a = node();
    const b = node();
    expect(await a.get('matching.ownFleetFirst')).toBe(true); // warms the cache
    await b.set(actor, 'matching.ownFleetFirst', false, { scope: 'GLOBAL' });
    expect(await a.get('matching.ownFleetFirst')).toBe(false);
  });

  it('even when the cache delete is lost, the old value is gone within 5 seconds', async () => {
    const { node, redis } = build();
    const a = node();
    const b = node();
    expect(await a.get('matching.ownFleetFirst')).toBe(true);
    redis.dropDeletes = true; // the invalidation never arrives
    await b.set(actor, 'matching.ownFleetFirst', false, { scope: 'GLOBAL' });
    expect(await a.get('matching.ownFleetFirst')).toBe(true); // stale, as the worst case
    redis.now += 5000;
    expect(await a.get('matching.ownFleetFirst')).toBe(false);
  });

  it('a reader that refills the cache with the old value after the write is also bounded', async () => {
    const { node, redis, prisma } = build();
    const a = node();
    const b = node();
    await b.set(actor, 'matching.ownFleetFirst', false, { scope: 'GLOBAL' });
    // simulate the race: stale value written into the cache after the delete
    await redis.cache.set(
      'settings:v1:matching.ownFleetFirst:GLOBAL:-',
      JSON.stringify({ v: true }),
      'EX',
      cacheTtlSec('matching.ownFleetFirst'),
    );
    expect(await a.get('matching.ownFleetFirst')).toBe(true);
    redis.now += 5000;
    expect(await a.get('matching.ownFleetFirst')).toBe(false);
    expect(prisma).toBeDefined();
  });
});

const withPhases = async (phases: string, fn: () => Promise<void> | void) => {
  const prev = process.env['LICENSED_PHASES'];
  process.env['LICENSED_PHASES'] = phases;
  try {
    await fn();
  } finally {
    if (prev === undefined) delete process.env['LICENSED_PHASES'];
    else process.env['LICENSED_PHASES'] = prev;
  }
};

describe('licensed phases are a deployment setting (D-96)', () => {
  it('read from LICENSED_PHASES, default phase 1, junk ignored', () => {
    expect(licensedPhases(undefined)).toEqual([1]);
    expect(licensedPhases('')).toEqual([1]);
    expect(licensedPhases('1, 2')).toEqual([1, 2]);
    expect(licensedPhases('x,9')).toEqual([1]);
  });
});

describe('the licence lock on every write path (D-96)', () => {
  const ask = (on: boolean) => ({
    vendorSuggest: false,
    ask: on,
    promises: false,
    rateOutlook: false,
  });

  it('a switch of an unlicensed phase cannot be turned on through the settings write', async () => {
    await withPhases('1', async () => {
      const { node, audit } = build();
      await expect(
        node().set(actor, 'ai.extras', ask(true), { scope: 'GLOBAL' }),
      ).rejects.toMatchObject({ code: 'FLAG_NOT_LICENSED' });
      await expect(
        node().set(
          actor,
          'sms.fallback',
          { enabled: true, costPaisePerPart: 20 },
          { scope: 'GLOBAL' },
        ),
      ).resolves.toBeDefined(); // default is already on: unchanged
      expect(audit.record).toHaveBeenCalledTimes(1);
    });
  });

  it('turning off is allowed, and so is editing other fields while the switch stays where it is', async () => {
    const { node } = build();
    const svc = node();
    await withPhases('1,2,3', async () => {
      await svc.set(actor, 'ai.extras', ask(true), { scope: 'GLOBAL' });
    });
    await withPhases('1', async () => {
      // stored value is already on: unchanged writes keep working
      await expect(
        svc.set(actor, 'ai.extras', ask(true), { scope: 'GLOBAL' }),
      ).resolves.toBeDefined();
      await svc.set(
        actor,
        'sms.fallback',
        { enabled: true, costPaisePerPart: 30 },
        { scope: 'GLOBAL' },
      );
      await expect(
        svc.set(actor, 'ai.extras', ask(false), { scope: 'GLOBAL' }),
      ).resolves.toBeDefined();
      await svc.set(
        actor,
        'sms.fallback',
        { enabled: false, costPaisePerPart: 30 },
        { scope: 'GLOBAL' },
      );
      // off, other field edited: allowed
      await expect(
        svc.set(
          actor,
          'sms.fallback',
          { enabled: false, costPaisePerPart: 40 },
          { scope: 'GLOBAL' },
        ),
      ).resolves.toBeDefined();
      // back on: refused
      await expect(
        svc.set(
          actor,
          'sms.fallback',
          { enabled: true, costPaisePerPart: 40 },
          { scope: 'GLOBAL' },
        ),
      ).rejects.toMatchObject({ code: 'FLAG_NOT_LICENSED' });
      expect((await svc.get('sms.fallback')).enabled).toBe(false);
    });
  });

  it('a reset is refused only when the default has the switch on', async () => {
    await withPhases('1', async () => {
      const { node } = build();
      const svc = node();
      // sms.fallback is on by default: falling back to it would turn it on
      await expect(svc.reset(actor, 'sms.fallback', { scope: 'GLOBAL' })).rejects.toMatchObject({
        code: 'FLAG_NOT_LICENSED',
      });
      // ai.extras defaults to off: reset is fine
      await expect(svc.reset(actor, 'ai.extras', { scope: 'GLOBAL' })).resolves.toBeDefined();
      // a licensed phase is never affected
      await expect(
        svc.reset(actor, 'matching.ownFleetFirst', { scope: 'GLOBAL' }),
      ).resolves.toBeDefined();
      expect(() => assertResetLicensed('ai.extras', ask(true))).toThrow();
      expect(() => assertResetLicensed('ai.extras', ask(false))).not.toThrow();
    });
  });

  it('change requests are refused at submit and again at approval (preview)', async () => {
    await withPhases('1', async () => {
      const { node } = build();
      await expect(
        node().preview('ai.extras', ask(true), { scope: 'GLOBAL' }),
      ).rejects.toMatchObject({ code: 'FLAG_NOT_LICENSED' });
      await expect(
        node().preview('ai.extras', ask(false), { scope: 'GLOBAL' }),
      ).resolves.toBeDefined();
    });
    await withPhases('1,2', async () => {
      const { node } = build();
      await expect(
        node().preview('ai.extras', ask(true), { scope: 'GLOBAL' }),
      ).resolves.toBeDefined();
    });
  });

  it('the pure check: on only where it was off, in a locked phase', () => {
    withPhases('1', () => {
      expect(() => assertSwitchesLicensed('ai.extras', ask(false), ask(true))).toThrow();
      expect(() => assertSwitchesLicensed('ai.extras', ask(true), ask(true))).not.toThrow();
      expect(() => assertSwitchesLicensed('ai.extras', ask(true), ask(false))).not.toThrow();
      expect(() => assertSwitchesLicensed('matching.ownFleetFirst', false, true)).not.toThrow();
    });
  });
});

describe('FeatureFlagsService', () => {
  const prevPhases = process.env['LICENSED_PHASES'];
  beforeAll(() => {
    process.env['LICENSED_PHASES'] = '1';
  });
  afterAll(() => {
    if (prevPhases === undefined) delete process.env['LICENSED_PHASES'];
    else process.env['LICENSED_PHASES'] = prevPhases;
  });
  const make = () => {
    const { node, audit } = build();
    return { svc: new FeatureFlagsService(node(), audit as never), audit };
  };

  it('lists flags with phase and locked state', async () => {
    const { svc } = make();
    const res = await svc.list();
    const own = res.data.find((f) => f.id === 'ownFleetFirst')!;
    expect(own).toMatchObject({ enabled: true, locked: false, phase: 1 });
    const ask = res.data.find((f) => f.id === 'aiAsk')!;
    expect(ask).toMatchObject({ locked: true, phase: 2, enabled: false });
  });

  it('a Phase 2 flag that is not licensed cannot be switched on (FLAG_NOT_LICENSED), but can be switched off', async () => {
    const { svc, audit } = make();
    await expect(svc.toggle(actor, 'aiAsk', false)).resolves.toMatchObject({ enabled: false });
    await expect(svc.toggle(actor, 'aiAsk', true)).rejects.toMatchObject({
      code: 'FLAG_NOT_LICENSED',
    });
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('switches a flag held in a field of an object setting and audits old and new', async () => {
    const { svc, audit } = make();
    const res = await svc.toggle(actor, 'whatsappRateReading', false, 'pilot');
    expect(res.enabled).toBe(false);
    const entries = audit.record.mock.calls.map((c) => c[0]);
    expect(entries.map((e) => e.entity)).toEqual(['Setting', 'FeatureFlag']);
    expect(entries[1]).toMatchObject({
      before: { enabled: true },
      after: { enabled: false },
      reason: 'pilot',
    });
    // the other fields of the object are kept
    expect(entries[0].after.value).toMatchObject({
      useAi: true,
      minConfidence: 0.5,
      enabled: false,
    });
  });

  it('switching to the current position changes and audits nothing', async () => {
    const { svc, audit } = make();
    await svc.toggle(actor, 'ownFleetFirst', true);
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('an unknown flag is 404', async () => {
    const { svc } = make();
    await expect(svc.toggle(actor, 'nope', true)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
