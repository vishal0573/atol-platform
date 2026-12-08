import { Injectable, Logger } from '@nestjs/common';
import { Prisma, SettingScope } from '@prisma/client';
import { ZodIssue } from 'zod';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { AppException, RawFieldError } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import {
  assertResetLicensed,
  assertSwitchesLicensed,
  FLAG_CACHE_TTL_SEC,
  FLAG_SETTING_KEYS,
} from './feature-flags.catalogue';
import { SETTING_DEFS, SettingDef, SettingKey, SettingValues } from './settings.registry';

/** Cache TTL: a change is visible everywhere within one minute even if an invalidation is lost (ATOL-220). */
export const SETTINGS_CACHE_TTL_SEC = 60;

export interface SettingContext {
  branchId?: string;
}

export interface SettingTarget {
  scope: 'GLOBAL' | 'BRANCH';
  scopeId?: string;
}

/**
 * A feature-flag setting is cached for only a few seconds: the write deletes the entry, and the short TTL bounds the
 * damage of a lost delete or of a reader that refills the cache with the old value just after it (US-M16-10: 5 s).
 */
export const cacheTtlSec = (key: string): number =>
  FLAG_SETTING_KEYS.has(key) ? FLAG_CACHE_TTL_SEC : SETTINGS_CACHE_TTL_SEC;

const cacheKey = (key: string, scope: string, scopeId?: string | null) =>
  `settings:v1:${key}:${scope}:${scopeId ?? '-'}`;

/** Maps zod issues to RFC 7807 field errors (MIN / MAX / ENUM / INVALID_FORMAT). */
export function toFieldErrors(key: string, issues: ZodIssue[]): RawFieldError[] {
  return issues.map((i) => {
    const field = [key, ...i.path.map(String)].join('.');
    switch (i.code) {
      case 'too_small':
        return { field, code: 'MIN', params: { min: Number(i.minimum) } };
      case 'too_big':
        return { field, code: 'MAX', params: { max: Number(i.maximum) } };
      case 'custom': {
        const p = (i as { params?: { code?: string } & Record<string, unknown> }).params;
        if (!p?.code) return { field, code: 'INVALID_FORMAT' };
        const { code, ...rest } = p;
        return { field, code, params: rest as Record<string, string | number> };
      }
      case 'invalid_enum_value':
        return { field, code: 'ENUM', params: { values: i.options.join(', ') } };
      default:
        return { field, code: 'INVALID_FORMAT' };
    }
  });
}

/**
 * Typed runtime settings over the `settings` table (ATOL-220, doc 09 section "Runtime settings"). Reads are cached in
 * Redis for 60 s and the cache entry is deleted on every write, so changes apply without a release. Every write is
 * validated against the registry (zod ranges) and audited with before/after.
 */
@Injectable()
export class SettingsService {
  private readonly logger = new Logger(SettingsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly audit: AuditService,
  ) {}

  private def(key: string): SettingDef {
    const def = SETTING_DEFS.get(key);
    if (!def) throw new AppException('NOT_FOUND');
    return def;
  }

  /** Raw stored override (undefined = none), through the cache. */
  private async stored(
    key: string,
    scope: SettingScope,
    scopeId?: string | null,
  ): Promise<unknown> {
    const ck = cacheKey(key, scope, scopeId);
    const hit = await this.redis.cache.get(ck).catch(() => null);
    if (hit !== null && hit !== undefined) return (JSON.parse(hit) as { v?: unknown }).v;
    const row = await this.prisma.setting.findFirst({
      where: { key, scope, scopeId: scopeId ?? null },
      select: { value: true },
    });
    const value = row ? row.value : undefined;
    await this.redis.cache
      .set(ck, JSON.stringify({ v: value }), 'EX', cacheTtlSec(key))
      .catch(() => null);
    return value;
  }

  /** Effective value: BRANCH override, else GLOBAL override, else the registry default. */
  async get<K extends SettingKey>(key: K, ctx: SettingContext = {}): Promise<SettingValues[K]> {
    return (await this.resolve(key, ctx)).value as SettingValues[K];
  }

  async resolve(key: string, ctx: SettingContext = {}) {
    const def = this.def(key);
    const layers: { scope: SettingScope; scopeId?: string }[] = [];
    if (ctx.branchId && def.scopes.includes('BRANCH'))
      layers.push({ scope: 'BRANCH', scopeId: ctx.branchId });
    layers.push({ scope: 'GLOBAL' });
    for (const layer of layers) {
      const raw = await this.stored(key, layer.scope, layer.scopeId);
      if (raw === undefined) continue;
      const parsed = def.schema.safeParse(raw);
      if (parsed.success) return { value: parsed.data as unknown, source: layer.scope };
      this.logger.warn(
        `Stored setting ${key} (${layer.scope}) is invalid, ignoring: ${parsed.error.message}`,
      );
    }
    return { value: def.default as unknown, source: 'DEFAULT' as const };
  }

  /** Registry default of a key (for editors that offer "restore the seed"). */
  defaultOf(key: string): unknown {
    return this.def(key).default;
  }

  async list() {
    // One query for every global override (admin screen: always fresh, no per-key round trips).
    const rows = await this.prisma.setting.findMany({
      where: { scope: 'GLOBAL', key: { in: [...SETTING_DEFS.keys()] } },
      select: { key: true, value: true },
    });
    const stored = new Map(rows.map((r) => [r.key, r.value]));
    const data = [...SETTING_DEFS.values()].map((def) => {
      const raw = stored.get(def.key);
      const parsed = raw === undefined ? undefined : def.schema.safeParse(raw);
      return {
        key: def.key,
        group: def.group,
        description: def.description,
        value: parsed?.success ? (parsed.data as unknown) : def.default,
        default: def.default,
        overridden: raw !== undefined,
        scopes: def.scopes,
      };
    });
    return { data };
  }

  async getOne(key: string, target: SettingTarget) {
    const def = this.def(key);
    this.assertTarget(def, target);
    const ctx = target.scope === 'BRANCH' ? { branchId: target.scopeId } : {};
    const resolved = await this.resolve(key, ctx);
    return {
      key,
      ...resolved,
      default: def.default,
      description: def.description,
      scopes: def.scopes,
    };
  }

  private assertTarget(def: SettingDef, target: SettingTarget): void {
    if (target.scope === 'GLOBAL') {
      if (target.scopeId) {
        throw new AppException('VALIDATION_FAILED', undefined, {
          errors: [{ field: 'scopeId', code: 'INVALID_FORMAT' }],
        });
      }
      return;
    }
    if (!def.scopes.includes(target.scope) || !target.scopeId) {
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [
          {
            field: target.scopeId ? 'scope' : 'scopeId',
            code: target.scopeId ? 'ENUM' : 'REQUIRED',
            params: { values: def.scopes.join(', ') },
          },
        ],
      });
    }
  }

  /** Validates without writing; throws 422 with field errors (range, enum, cross-field). */
  validate(key: string, value: unknown): unknown {
    const def = this.def(key);
    const parsed = def.schema.safeParse(value);
    if (!parsed.success) {
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: toFieldErrors(key, parsed.error.issues),
      });
    }
    return parsed.data;
  }

  /**
   * Same checks as `set` without writing: known key, allowed target, value schema, branch exists. Returns the value now in
   * force for the target and the validated proposed value, for change requests (G1) and their diff.
   */
  async preview(key: string, value: unknown, target: SettingTarget) {
    const def = this.def(key);
    this.assertTarget(def, target);
    const after = this.validate(key, value);
    if (target.scope === 'BRANCH') {
      const branch = await this.prisma.branch.findUnique({
        where: { id: target.scopeId },
        select: { id: true },
      });
      if (!branch) throw new AppException('NOT_FOUND');
    }
    const ctx = target.scope === 'BRANCH' ? { branchId: target.scopeId } : {};
    const before = (await this.resolve(key, ctx)).value;
    // change requests are refused at submit and again at approval (D-96)
    assertSwitchesLicensed(key, before, after);
    return { before, after, description: def.description };
  }

  async set(actor: AuthUser, key: string, value: unknown, target: SettingTarget, reason?: string) {
    const def = this.def(key);
    this.assertTarget(def, target);
    let clean = this.validate(key, value);
    if (target.scope === 'BRANCH') {
      const branch = await this.prisma.branch.findUnique({
        where: { id: target.scopeId },
        select: { id: true },
      });
      if (!branch) throw new AppException('NOT_FOUND');
    }
    const scopeId = target.scope === 'GLOBAL' ? null : (target.scopeId as string);
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.setting.findFirst({ where: { key, scope: target.scope, scopeId } });
      if (def.normalize) clean = def.normalize(clean, existing?.value ?? def.default);
      // the licence lock of every switch lives here, so every write path reaches it (D-96)
      assertSwitchesLicensed(key, existing ? existing.value : def.default, clean);
      const jsonValue = clean === null ? Prisma.JsonNull : (clean as Prisma.InputJsonValue);
      const row = existing
        ? await tx.setting.update({
            where: { id: existing.id },
            data: { value: jsonValue, updatedBy: actor.id },
          })
        : await tx.setting.create({
            data: {
              key,
              scope: target.scope,
              scopeId,
              value: jsonValue,
              updatedBy: actor.id,
              createdBy: actor.id,
            },
          });
      await this.audit.record(
        {
          action: existing ? 'UPDATE' : 'CREATE',
          entity: 'Setting',
          entityId: row.id,
          actorId: actor.id,
          branchId: target.scope === 'BRANCH' ? scopeId : undefined,
          before: existing
            ? { key, scope: target.scope, scopeId, value: existing.value }
            : undefined,
          after: { key, scope: target.scope, scopeId, value: row.value },
          reason,
        },
        tx,
      );
    });
    await this.redis.cache.del(cacheKey(key, target.scope, scopeId)).catch(() => null);
    return this.getOne(key, target);
  }

  /** Removes an override (falls back to the next layer or the default). Audited. */
  async reset(actor: AuthUser, key: string, target: SettingTarget, reason?: string) {
    const def = this.def(key);
    this.assertTarget(def, target);
    const scopeId = target.scope === 'GLOBAL' ? null : (target.scopeId as string);
    assertResetLicensed(key, def.default);
    await this.prisma.$transaction(async (tx) => {
      const existing = await tx.setting.findFirst({ where: { key, scope: target.scope, scopeId } });
      if (!existing) return;
      await tx.setting.delete({ where: { id: existing.id } });
      await this.audit.record(
        {
          action: 'DEACTIVATE',
          entity: 'Setting',
          entityId: existing.id,
          actorId: actor.id,
          branchId: target.scope === 'BRANCH' ? scopeId : undefined,
          before: { key, scope: target.scope, scopeId, value: existing.value },
          reason,
        },
        tx,
      );
    });
    await this.redis.cache.del(cacheKey(key, target.scope, scopeId)).catch(() => null);
    return this.getOne(key, target);
  }
}
