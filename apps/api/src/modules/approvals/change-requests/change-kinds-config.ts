import { Injectable } from '@nestjs/common';
import { IsString, MaxLength } from 'class-validator';
import type { LadderConfig } from '@atol/shared';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { CreateRoleDto, SetUserRolesDto, UpdateRoleDto } from '../../access/dto/access.dto';
import { RolesService } from '../../access/roles.service';
import { assertResetLicensed, assertSwitchesLicensed } from '../../config/feature-flags.catalogue';
import { SettingTargetQueryDto } from '../../config/dto/settings.dto';
import { LADDER_KEY } from '../../config/ladder-settings';
import { SettingsService } from '../../config/settings.service';
import { SetTrendConfigDto } from '../../drilldown/dto/trend-config.dto';
import { TrendService } from '../../drilldown/trend.service';
import { LadderAdminService } from '../../escalation/ladder-admin.service';
import { SaveLadderDto } from '../../escalation/ladder.dto';
import { AppException } from '../../../common/exceptions/app.exception';
import { ChangeDiff } from './change-kinds';
import {
  listDiff,
  nameOrCode,
  NoBody,
  Op,
  OpKind,
  Row,
  same,
  sortBy,
  str,
} from './change-kinds-org';

const rowOf = (v: unknown) => v as Row | null;

/** Roles and who holds them: the write routes under `access.roles` that have no kind of their own (D-95). */
@Injectable()
export class RoleAdminKind extends OpKind {
  readonly kind = 'ROLE_ADMIN';
  readonly permission = 'access.roles';
  protected readonly ops: Record<string, Op>;

  constructor(prisma: PrismaService, roles: RolesService) {
    super();
    const loadRole = async (id: string) => rowOf(await prisma.role.findUnique({ where: { id } }));
    this.ops = {
      ROLE_CREATE: {
        dto: CreateRoleDto,
        key: (b) => str(b['code']),
        label: nameOrCode,
        check: async (user, _id, body) => {
          await roles.previewCreate(user, body as unknown as CreateRoleDto);
        },
        run: (u, _id, d) => roles.create(u, d as CreateRoleDto),
      },
      ROLE_UPDATE: {
        dto: UpdateRoleDto,
        withId: true,
        load: loadRole,
        label: nameOrCode,
        check: async (user, id, body) => {
          await roles.previewUpdate(user, id as string, body as UpdateRoleDto);
        },
        run: (u, id, d) => roles.update(u, id as string, d as UpdateRoleDto),
      },
      // `DELETE /roles/:id`: a role is deactivated, never hard-deleted
      ROLE_DEACTIVATE: {
        dto: NoBody,
        withId: true,
        load: loadRole,
        label: nameOrCode,
        diff: (_b, c) =>
          c?.['isActive'] === false ? [] : [{ field: 'isActive', before: true, after: false }],
        check: async (user, id) => {
          await roles.previewUpdate(user, id as string, { isActive: false });
        },
        run: (u, id) => roles.deactivate(u, id as string),
      },
      USER_ROLES: {
        dto: SetUserRolesDto,
        withId: true,
        load: async (id) => {
          const user = await prisma.user.findUnique({
            where: { id },
            select: { id: true, mobile: true, email: true, employee: { select: { name: true } } },
          });
          if (!user) return null;
          const [rows, all] = await Promise.all([
            prisma.userRole.findMany({
              where: { userId: id },
              select: { roleId: true, scopeType: true, scopeId: true },
            }),
            prisma.role.findMany({ select: { id: true, code: true } }),
          ]);
          return {
            name: user.employee?.name ?? user.email ?? user.mobile,
            assignments: rows,
            codes: Object.fromEntries(all.map((r) => [r.id, r.code])),
          } as Row;
        },
        label: (_b, c) => str(c?.['name']),
        // nobody changes their own roles: refused when sent, not only when applied
        check: async (user, id, body) => {
          // structure only: the grant limits of a user's roles were checked when applied, as before (D-95)
          await roles.previewUserRoles(user, id as string, body as unknown as SetUserRolesDto, {
            grants: false,
          });
        },
        diff: (b, c) => {
          const codes = (c?.['codes'] ?? {}) as Record<string, string>;
          const show = (i: Row) => {
            const scope = i['scopeType'] ? ` [${String(i['scopeType'])}]` : '';
            return `${codes[String(i['roleId'])] ?? String(i['roleId'])}${scope}`;
          };
          const norm = (v: unknown) => sortBy(((v as Row[] | undefined) ?? []).map(show), (x) => x);
          return listDiff('roles', norm(c?.['assignments']), norm(b['roles']));
        },
        run: (u, id, d) => roles.setUserRoles(u, id as string, d as SetUserRolesDto),
      },
    };
  }
}

/** The escalation ladder editor: `PUT /escalation-ladder` under `config.manage` (D-95). */
@Injectable()
export class EscalationLadderKind extends OpKind {
  readonly kind = 'ESCALATION_LADDER';
  readonly permission = 'config.manage';
  protected readonly ops: Record<string, Op>;

  constructor(settings: SettingsService, ladder: LadderAdminService) {
    super();
    this.ops = {
      LADDER_SAVE: {
        dto: SaveLadderDto,
        key: () => 'ladder',
        label: () => 'escalation-ladder',
        // the same validation as the direct save: version the editor loaded, then the registry schema
        loadFor: async (b) => {
          const live = (await settings.resolve(LADDER_KEY)).value as LadderConfig;
          if (live.version !== b['expectedVersion']) throw new AppException('VERSION_CONFLICT');
          const { before, after } = await settings.preview(
            LADDER_KEY,
            { ...(b['config'] as Record<string, unknown>), version: live.version },
            { scope: 'GLOBAL' },
          );
          return { before, after } as Row;
        },
        diff: (_b, c) => {
          const before = (c?.['before'] ?? {}) as Row;
          const after = (c?.['after'] ?? {}) as Row;
          const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
            (k) => k !== 'version',
          );
          return keys.flatMap((k) => listDiff(k, before[k], after[k]));
        },
        run: (u, _id, d) => {
          const dto = d as SaveLadderDto;
          return ladder.save(u, dto.config, dto.expectedVersion, dto.reason);
        },
      },
    };
  }
}

/** Trend alert settings: `PUT /analytics/trend-alerts/config` under `analytics.config` (D-95). */
@Injectable()
export class TrendAlertsKind extends OpKind {
  readonly kind = 'TREND_ALERTS';
  readonly permission = 'analytics.config';
  protected readonly ops: Record<string, Op>;

  constructor(trend: TrendService) {
    super();
    this.ops = {
      TREND_CONFIG: {
        dto: SetTrendConfigDto,
        key: () => 'trend-alerts',
        label: () => 'trend-alerts',
        loadFor: async () => ({ ...(await trend.config()) }) as unknown as Row,
        // the licence lock (D-96) applies to the switch of this setting like on every other path
        check: async (_u, _id, plain, current) =>
          assertSwitchesLicensed('analytics.trendAlerts', current, plain),
        run: (u, _id, d) => trend.setConfig(u, d as SetTrendConfigDto),
      },
    };
  }
}

class SettingResetDto extends SettingTargetQueryDto {
  @IsString()
  @MaxLength(120)
  key!: string;
}

/** `DELETE /settings/:key`: remove an override so the next layer (or the default) applies; under `config.manage` (D-95). */
@Injectable()
export class SettingResetKind extends OpKind {
  readonly kind = 'SETTING_RESET';
  readonly permission = 'config.manage';
  protected readonly ops: Record<string, Op>;

  constructor(settings: SettingsService) {
    super();
    const targetOf = (b: Row) =>
      b['scope'] === 'BRANCH'
        ? ({ scope: 'BRANCH', scopeId: b['scopeId'] as string } as const)
        : ({ scope: 'GLOBAL' } as const);
    this.ops = {
      SETTING_RESET: {
        dto: SettingResetDto,
        key: (b) => `${str(b['key'])}|${str(b['scope'])}|${str(b['scopeId'])}`,
        label: (b) => str(b['key']),
        loadFor: async (b) => {
          const key = str(b['key']);
          const target = targetOf(b);
          const now = await settings.getOne(key, target);
          assertResetLicensed(key, now.default);
          // an override exists at this scope only when the value in force comes from it
          const exists = now.source === target.scope;
          const next = exists
            ? target.scope === 'BRANCH'
              ? (await settings.getOne(key, { scope: 'GLOBAL' })).value
              : now.default
            : now.value;
          return { exists, before: now.value, after: next } as Row;
        },
        diff: (b, c): ChangeDiff[] =>
          c?.['exists'] && !same(c['before'], c['after'])
            ? [{ field: str(b['key']), before: c['before'], after: c['after'] }]
            : [],
        run: async (u, _id, d) => {
          const dto = d as SettingResetDto;
          await settings.reset(u, dto.key, targetOf(dto as unknown as Row));
        },
      },
    };
  }
}

export const CONFIG_CHANGE_KINDS = [
  RoleAdminKind,
  EscalationLadderKind,
  TrendAlertsKind,
  SettingResetKind,
] as const;
