import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { z, ZodTypeAny } from 'zod';
import type { AuthUser } from '../../../common/auth-user';
import { AppException } from '../../../common/exceptions/app.exception';
import { RolesService } from '../../access/roles.service';
import { SettingsService } from '../../config/settings.service';

/** One changed field as shown to the approver (inbox) and stored with the request. */
export interface ChangeDiff {
  field: string;
  before?: unknown;
  after?: unknown;
}

export interface PreparedChange {
  /** Validated, normalised payload; this is what is stored and applied. */
  data: Record<string, unknown>;
  /** Record the request is about: one open request per record and kind. */
  entityType: string;
  entityId: string;
  /** Short name shown in the inbox and in notifications (role name, setting key). */
  label: string;
  diff: ChangeDiff[];
}

export interface ApplyContext {
  requestId: string;
  reason: string | null;
}

/**
 * One kind of administrative change that MD / Director propose and another approver applies (G1, doc 03 "A" cells).
 * Adding a kind = one class here plus its registration in `CHANGE_KINDS` (approvals.module).
 */
export interface ChangeKind {
  /** Value of `kind` in the request payload (stable, stored). */
  readonly kind: string;
  /** The "A"-cell permission a submitter must hold. */
  readonly permission: string;
  /** Validates the payload for `user` exactly like the direct route would, without writing. */
  validate(user: AuthUser, raw: unknown): Promise<PreparedChange>;
  /** Live diff of a stored payload against the current state (no permission checks). */
  describe(data: Record<string, unknown>): Promise<{ label: string; diff: ChangeDiff[] }>;
  /** Applies it through the normal service path as `approver`; the service writes its own audit entry. */
  apply(approver: AuthUser, data: Record<string, unknown>, ctx: ApplyContext): Promise<unknown>;
}

export const CHANGE_KINDS = Symbol('CHANGE_KINDS');

/** Stable UUID for a record that has no id of its own (a setting key), so "one open request per record" holds. */
export function uuidFromKey(key: string): string {
  const h = createHash('sha1').update(key).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export function parsePayload<S extends ZodTypeAny>(schema: S, raw: unknown): z.infer<S> {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new AppException('VALIDATION_FAILED', undefined, {
      errors: parsed.error.issues.map((i) => ({
        field: ['payload', ...i.path].join('.'),
        code:
          i.code === 'invalid_type' && i.received === 'undefined' ? 'REQUIRED' : 'INVALID_FORMAT',
      })),
    });
  }
  return parsed.data;
}

const noChange = () =>
  new AppException('VALIDATION_FAILED', undefined, {
    errors: [{ field: 'payload', code: 'NO_CHANGE' }],
  });

const codeSet = z.array(z.string().min(1).max(80)).max(500);
const roleSet = z.object({ roleId: z.string().uuid(), codes: codeSet });

abstract class RoleSetKind implements ChangeKind {
  abstract readonly kind: string;
  abstract readonly permission: string;
  protected abstract readonly what: 'permission' | 'fieldGroup';
  protected abstract readonly entityType: string;
  constructor(protected readonly roles: RolesService) {}

  private diffOf(d: { added: string[]; removed: string[] }): ChangeDiff[] {
    return [
      ...(d.added.length ? [{ field: 'added', after: d.added }] : []),
      ...(d.removed.length ? [{ field: 'removed', before: d.removed }] : []),
    ];
  }

  async validate(user: AuthUser, raw: unknown): Promise<PreparedChange> {
    const p = parsePayload(roleSet, raw);
    const codes = [...new Set(p.codes)].sort();
    const { role, diff } = await this.roles.previewSet(user, p.roleId, codes, this.what);
    if (!diff.added.length && !diff.removed.length) throw noChange();
    return {
      data: { roleId: p.roleId, codes },
      entityType: this.entityType,
      entityId: p.roleId,
      label: role.name,
      diff: this.diffOf(diff),
    };
  }

  async describe(data: Record<string, unknown>) {
    const p = parsePayload(roleSet, data);
    const { role, diff } = await this.roles.diffSet(p.roleId, p.codes, this.what);
    return { label: role.name, diff: this.diffOf(diff) };
  }

  apply(approver: AuthUser, data: Record<string, unknown>) {
    const p = parsePayload(roleSet, data);
    return this.what === 'permission'
      ? this.roles.setPermissions(approver, p.roleId, p.codes)
      : this.roles.setFieldGroups(approver, p.roleId, p.codes);
  }
}

/** `PUT /roles/:id/permissions` for an MD / Director (`access.roles`). */
@Injectable()
export class RolePermissionsKind extends RoleSetKind {
  readonly kind = 'ROLE_PERMISSIONS';
  readonly permission = 'access.roles';
  protected readonly what = 'permission' as const;
  protected readonly entityType = 'RolePermissions';
  constructor(roles: RolesService) {
    super(roles);
  }
}

/** `PUT /roles/:id/field-groups` for an MD / Director (`access.field_groups`). */
@Injectable()
export class RoleFieldGroupsKind extends RoleSetKind {
  readonly kind = 'ROLE_FIELD_GROUPS';
  readonly permission = 'access.field_groups';
  protected readonly what = 'fieldGroup' as const;
  protected readonly entityType = 'RoleFieldGroups';
  constructor(roles: RolesService) {
    super(roles);
  }
}

const settingPayload = z.object({
  key: z.string().min(1).max(120),
  value: z.unknown(),
  scope: z.enum(['GLOBAL', 'BRANCH']).default('GLOBAL'),
  scopeId: z.string().uuid().optional(),
});

/** `PATCH /settings/:key` for an MD / Director (`config.manage`). */
@Injectable()
export class SettingChangeKind implements ChangeKind {
  readonly kind = 'SETTING';
  readonly permission = 'config.manage';
  constructor(private readonly settings: SettingsService) {}

  private target(p: z.infer<typeof settingPayload>) {
    return { scope: p.scope, scopeId: p.scopeId };
  }

  async validate(_user: AuthUser, raw: unknown): Promise<PreparedChange> {
    const p = parsePayload(settingPayload, raw);
    const { before, after } = await this.settings.preview(p.key, p.value, this.target(p));
    if (JSON.stringify(before) === JSON.stringify(after)) throw noChange();
    return {
      data: {
        key: p.key,
        value: after,
        scope: p.scope,
        ...(p.scopeId ? { scopeId: p.scopeId } : {}),
      },
      entityType: 'Setting',
      entityId: uuidFromKey(`${p.key}|${p.scope}|${p.scopeId ?? ''}`),
      label: p.key,
      diff: [{ field: p.key, before, after }],
    };
  }

  async describe(data: Record<string, unknown>) {
    const p = parsePayload(settingPayload, data);
    const { before, after } = await this.settings.preview(p.key, p.value, this.target(p));
    return { label: p.key, diff: [{ field: p.key, before, after }] };
  }

  apply(approver: AuthUser, data: Record<string, unknown>, ctx: ApplyContext) {
    const p = parsePayload(settingPayload, data);
    return this.settings.set(
      approver,
      p.key,
      p.value,
      this.target(p),
      `Change request ${ctx.requestId}${ctx.reason ? `: ${ctx.reason}` : ''}`.slice(0, 300),
    );
  }
}

const groupPayload = z.object({
  values: z.record(z.string(), z.unknown()),
  branchId: z.string().uuid().optional(),
});

/** A form that writes several settings at once (the services behind them only loop `SettingsService.set`). */
abstract class SettingsGroupKind implements ChangeKind {
  abstract readonly kind: string;
  abstract readonly permission: string;
  /** Form field -> setting key. */
  protected abstract readonly fields: Record<string, string>;
  /** Whether a branch override may be proposed. */
  protected readonly branchScoped: boolean = false;
  constructor(protected readonly settings: SettingsService) {}

  private target(p: z.infer<typeof groupPayload>) {
    return this.branchScoped && p.branchId
      ? ({ scope: 'BRANCH', scopeId: p.branchId } as const)
      : ({ scope: 'GLOBAL' } as const);
  }

  private async changes(p: z.infer<typeof groupPayload>) {
    const unknown = Object.keys(p.values).filter((f) => !(f in this.fields));
    if (unknown.length)
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: unknown.map((f) => ({ field: `payload.values.${f}`, code: 'UNKNOWN_FIELD' })),
      });
    const out: { field: string; key: string; before: unknown; after: unknown }[] = [];
    for (const [field, value] of Object.entries(p.values)) {
      if (value === undefined) continue;
      const key = this.fields[field] as string;
      const { before, after } = await this.settings.preview(key, value, this.target(p));
      if (JSON.stringify(before) !== JSON.stringify(after)) out.push({ field, key, before, after });
    }
    return out;
  }

  protected abstract label(): string;

  async validate(_user: AuthUser, raw: unknown): Promise<PreparedChange> {
    const p = parsePayload(groupPayload, raw);
    const changes = await this.changes(p);
    if (!changes.length) throw noChange();
    const target = this.target(p);
    return {
      data: {
        values: Object.fromEntries(changes.map((c) => [c.field, c.after])),
        ...(target.scope === 'BRANCH' ? { branchId: target.scopeId } : {}),
      },
      entityType: this.kind,
      entityId: uuidFromKey(`${this.kind}|${target.scope === 'BRANCH' ? target.scopeId : ''}`),
      label: this.label(),
      diff: changes.map((c) => ({ field: c.field, before: c.before, after: c.after })),
    };
  }

  async describe(data: Record<string, unknown>) {
    const p = parsePayload(groupPayload, data);
    const changes = await this.changes(p);
    return {
      label: this.label(),
      diff: changes.map((c) => ({ field: c.field, before: c.before, after: c.after })),
    };
  }

  async apply(approver: AuthUser, data: Record<string, unknown>, ctx: ApplyContext) {
    const p = parsePayload(groupPayload, data);
    const reason = `Change request ${ctx.requestId}${ctx.reason ? `: ${ctx.reason}` : ''}`.slice(
      0,
      300,
    );
    for (const [field, value] of Object.entries(p.values)) {
      const key = this.fields[field];
      if (key && value !== undefined)
        await this.settings.set(approver, key, value, this.target(p), reason);
    }
  }
}

/** `PUT /ai/settings` for an MD / Director (`config.ai`). */
@Injectable()
export class AiSettingsKind extends SettingsGroupKind {
  readonly kind = 'AI_SETTINGS';
  readonly permission = 'config.ai';
  protected readonly fields = {
    enabled: 'ai.enabled',
    provider: 'ai.provider',
    fallbackProvider: 'ai.fallbackProvider',
    models: 'ai.models',
    features: 'ai.features',
    monthlyBudgetPaise: 'ai.monthlyBudgetPaise',
    alertPercent: 'ai.alertPercent',
    dailyQuotaPerFeature: 'ai.dailyQuotaPerFeature',
    sources: 'ai.sources',
    briefing: 'ai.briefing',
    prices: 'ai.prices',
  };
  constructor(settings: SettingsService) {
    super(settings);
  }
  protected label() {
    return 'ai';
  }
}

/** `PUT /analytics/targets` for an MD / Director (`analytics.config`). */
@Injectable()
export class FunnelTargetsKind extends SettingsGroupKind {
  readonly kind = 'FUNNEL_TARGETS';
  readonly permission = 'analytics.config';
  protected override readonly branchScoped = true;
  protected readonly fields = {
    enquiryConversionPct: 'analytics.target.enquiryConversionPct',
    placementSuccessPct: 'analytics.target.placementSuccessPct',
    rateSentInTimePct: 'analytics.target.rateSentInTimePct',
  };
  constructor(settings: SettingsService) {
    super(settings);
  }
  protected label() {
    return 'targets';
  }
}
