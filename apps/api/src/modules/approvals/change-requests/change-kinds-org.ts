import { Injectable } from '@nestjs/common';
import { instanceToPlain, plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { z } from 'zod';
import type { AuthUser } from '../../../common/auth-user';
import { AppException } from '../../../common/exceptions/app.exception';
import { flattenValidationErrors } from '../../../common/exceptions/validation-errors';
import { PrismaService } from '../../../common/prisma/prisma.service';
import {
  CreateBranchDto,
  CreateDesignationDto,
  CreateEmployeeDto,
  CreateHolidayDto,
  CreateRegionDto,
  CreateZoneDto,
  DeactivateEmployeeDto,
  PutCoverageDto,
  PutEmployeeBranchesDto,
  PutVerticalLevelsDto,
  PutWorkingHoursDto,
  UpdateBranchDto,
  UpdateDesignationDto,
  UpdateEmployeeDto,
  UpdateLevelDto,
  UpdateRegionDto,
  UpdateZoneDto,
} from '../../org/dto/org.dto';
import { EmployeesService } from '../../org/employees.service';
import { LevelsService } from '../../org/levels.service';
import { OrgStructureService } from '../../org/org-structure.service';
import {
  ApplyContext,
  ChangeDiff,
  ChangeKind,
  parsePayload,
  PreparedChange,
  uuidFromKey,
} from './change-kinds';

export type Row = Record<string, unknown>;
export type DtoClass = new () => object;

/** One write route of the org / employee area, expressed as a change-request operation (G1, D-92). */
export interface Op {
  /** DTO of the direct route; the body is validated against it exactly like the global validation pipe does. */
  dto: DtoClass;
  /** The operation targets an existing record (`id` in the payload) that must exist. */
  withId?: boolean;
  /** Current state of the record: proves it exists and gives the "old value" of the diff. */
  load?: (id: string) => Promise<Row | null>;
  /** Current state for operations without an id (bulk replace of a list): gives the "old value" of the diff. */
  loadFor?: (body: Row) => Promise<Row | null>;
  /** Stable text that identifies the record of a create / bulk operation (one open request per record). */
  key?: (body: Row) => string;
  label: (body: Row, current: Row | null) => string;
  /** Diff for operations that are not a field-by-field update (replace-all lists, deactivation). */
  diff?: (body: Row, current: Row | null) => ChangeDiff[];
  /**
   * Rules of the direct route that need the requester or the database (grant limits, role in use). Runs when the request is
   * sent and again when the approver decides it, never for the live diff of the inbox.
   */
  check?: (user: AuthUser, id: string | undefined, body: Row, current: Row | null) => Promise<void>;
  /** Runs the normal service call as the approver. */
  run: (approver: AuthUser, id: string | undefined, dto: object) => Promise<unknown>;
}

const opPayload = z.object({
  op: z.string().min(1).max(40),
  id: z.string().uuid().optional(),
  body: z.record(z.string(), z.unknown()).default({}),
});

/** DTO of an operation that takes no body (the direct route is `DELETE`): any field in the body is refused. */
export class NoBody {}

/** Validates a body against the DTO of the direct route (whitelist, no unknown fields, same codes). */
async function parseBody(cls: DtoClass, body: unknown): Promise<{ dto: object; plain: Row }> {
  if (cls === NoBody) {
    const extra = Object.keys((body ?? {}) as Row);
    if (extra.length)
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: extra.map((f) => ({ field: `payload.body.${f}`, code: 'UNKNOWN_FIELD' })),
      });
    return { dto: new NoBody(), plain: {} };
  }
  const dto = plainToInstance(cls, body ?? {}, { enableImplicitConversion: false });
  const errors = await validate(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
    stopAtFirstError: false,
  });
  if (errors.length)
    throw new AppException('VALIDATION_FAILED', undefined, {
      errors: flattenValidationErrors(errors, 'payload.body'),
    });
  return { dto, plain: instanceToPlain(dto) as Row };
}

const plainValue = (v: unknown): unknown =>
  v instanceof Date
    ? v.toISOString().endsWith('T00:00:00.000Z')
      ? v.toISOString().slice(0, 10)
      : v.toISOString()
    : v;

export const same = (a: unknown, b: unknown) =>
  JSON.stringify(plainValue(a) ?? null) === JSON.stringify(plainValue(b) ?? null);

function fieldDiff(body: Row, current: Row | null): ChangeDiff[] {
  const out: ChangeDiff[] = [];
  for (const [field, after] of Object.entries(body)) {
    if (after === undefined) continue;
    if (!current) out.push({ field, after });
    else if (!same(current[field], after))
      out.push({ field, before: plainValue(current[field]), after });
  }
  return out;
}

/**
 * Base of the three org / employee kinds. A request carries `{ op, id?, body }`; the body is checked against the DTO of the
 * direct route when it is sent, and again (as the approver) when it is approved, then applied through the normal service.
 * Rules that need the database (unique codes, parent records, scope) run in the service at approval; a request that no
 * longer applies stays pending with the reason shown in the inbox.
 */
export abstract class OpKind implements ChangeKind {
  abstract readonly kind: string;
  abstract readonly permission: string;
  protected abstract readonly ops: Record<string, Op>;

  private op(name: string): Op {
    const op = this.ops[name];
    if (!op)
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'payload.op', code: 'ENUM', params: { values: Object.keys(this.ops) } }],
      });
    return op;
  }

  private async prepare(raw: unknown) {
    const p = parsePayload(opPayload, raw);
    const op = this.op(p.op);
    if (op.withId && !p.id)
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'payload.id', code: 'REQUIRED' }],
      });
    if (!op.withId && p.id)
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'payload.id', code: 'UNKNOWN_FIELD' }],
      });
    const { dto, plain } = await parseBody(op.dto, p.body);
    const current =
      op.withId && op.load
        ? await op.load(p.id as string)
        : op.loadFor
          ? await op.loadFor(plain)
          : null;
    if (op.withId && op.load && !current) throw new AppException('NOT_FOUND');
    const diff = op.diff ? op.diff(plain, current) : fieldDiff(plain, current);
    return { p, op, dto, plain, current, diff };
  }

  async validate(user: AuthUser, raw: unknown): Promise<PreparedChange> {
    const { p, op, plain, current, diff } = await this.prepare(raw);
    await op.check?.(user, p.id, plain, current);
    if (!diff.length)
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'payload', code: 'NO_CHANGE' }],
      });
    return {
      data: { op: p.op, ...(p.id ? { id: p.id } : {}), body: plain },
      entityType: p.op,
      entityId: p.id ?? uuidFromKey(`${this.kind}|${p.op}|${op.key?.(plain) ?? ''}`),
      label: op.label(plain, current),
      diff,
    };
  }

  async describe(data: Record<string, unknown>) {
    const { op, plain, current, diff } = await this.prepare(data);
    return { label: op.label(plain, current), diff };
  }

  async apply(approver: AuthUser, data: Record<string, unknown>, _ctx: ApplyContext) {
    const { p, op, dto } = await this.prepare(data);
    return op.run(approver, p.id, dto);
  }
}

/** Before / after of a replace-all list; empty when the proposal changes nothing. */
export const listDiff = (field: string, before: unknown, after: unknown): ChangeDiff[] =>
  same(before, after) ? [] : [{ field, before, after }];

export const sortBy = <T>(rows: T[], key: (r: T) => string) =>
  [...rows].sort((a, b) => key(a).localeCompare(key(b)));

const normDay = (d: Row) => ({
  weekday: d['weekday'],
  isOff: d['isOff'],
  opensAt: d['isOff'] ? '00:00' : (d['opensAt'] ?? null),
  closesAt: d['isOff'] ? '00:00' : (d['closesAt'] ?? null),
});
const normDays = (days: unknown) =>
  [...((days as Row[] | undefined) ?? [])].map(normDay).sort((a, b) => +a.weekday! - +b.weekday!);

export const str = (v: unknown) => (typeof v === 'string' ? v : '');
export const nameOrCode = (b: Row, c: Row | null) =>
  str(b['name']) || str(c?.['name']) || str(b['code']) || str(c?.['code']);

/** Zones, regions, branches, branch hours and coverage, holidays: the write routes under `org.manage`. */
@Injectable()
export class OrgStructureKind extends OpKind {
  readonly kind = 'ORG_STRUCTURE';
  readonly permission = 'org.manage';
  protected readonly ops: Record<string, Op>;

  constructor(prisma: PrismaService, org: OrgStructureService) {
    super();
    const row = (v: unknown) => v as Row | null;
    this.ops = {
      ZONE_CREATE: {
        dto: CreateZoneDto,
        key: (b) => str(b['code']),
        label: nameOrCode,
        run: (u, _id, d) => org.createZone(d as CreateZoneDto, u),
      },
      ZONE_UPDATE: {
        dto: UpdateZoneDto,
        withId: true,
        load: async (id) => row(await prisma.zone.findUnique({ where: { id } })),
        label: nameOrCode,
        run: (_u, id, d) => org.updateZone(id as string, d as UpdateZoneDto),
      },
      REGION_CREATE: {
        dto: CreateRegionDto,
        key: (b) => str(b['code']),
        label: nameOrCode,
        run: (u, _id, d) => org.createRegion(d as CreateRegionDto, u),
      },
      REGION_UPDATE: {
        dto: UpdateRegionDto,
        withId: true,
        load: async (id) => row(await prisma.region.findUnique({ where: { id } })),
        label: nameOrCode,
        run: (_u, id, d) => org.updateRegion(id as string, d as UpdateRegionDto),
      },
      BRANCH_CREATE: {
        dto: CreateBranchDto,
        key: (b) => str(b['code']),
        label: nameOrCode,
        run: (u, _id, d) => org.createBranch(d as CreateBranchDto, u),
      },
      BRANCH_UPDATE: {
        dto: UpdateBranchDto,
        withId: true,
        load: async (id) => row(await prisma.branch.findUnique({ where: { id } })),
        label: nameOrCode,
        run: (u, id, d) => org.updateBranch(id as string, d as UpdateBranchDto, u),
      },
      BRANCH_WORKING_HOURS: {
        dto: PutWorkingHoursDto,
        withId: true,
        load: async (id) => {
          const branch = await prisma.branch.findUnique({ where: { id } });
          if (!branch) return null;
          const days = await prisma.branchWorkingHour.findMany({ where: { branchId: id } });
          return { ...branch, days } as Row;
        },
        label: nameOrCode,
        diff: (b, c) => listDiff('days', normDays(c?.['days']), normDays(b['days'])),
        run: (u, id, d) => org.putWorkingHours(id as string, d as PutWorkingHoursDto, u),
      },
      BRANCH_COVERAGE: {
        dto: PutCoverageDto,
        withId: true,
        load: async (id) => {
          const branch = await prisma.branch.findUnique({ where: { id } });
          if (!branch) return null;
          const items = await prisma.branchCoverage.findMany({
            where: { branchId: id },
            select: { locationId: true, role: true },
          });
          return { ...branch, items } as Row;
        },
        label: nameOrCode,
        diff: (b, c) => {
          const norm = (v: unknown) =>
            sortBy(
              ((v as Row[] | undefined) ?? []).map((i) => ({
                locationId: i['locationId'],
                role: i['role'],
              })),
              (i) => `${i.locationId}:${i.role}`,
            );
          return listDiff('items', norm(c?.['items']), norm(b['items']));
        },
        run: (u, id, d) => org.putCoverage(id as string, d as PutCoverageDto, u),
      },
      HOLIDAY_CREATE: {
        dto: CreateHolidayDto,
        key: (b) => `${str(b['date'])}|${str(b['zoneId'])}|${str(b['branchId'])}`,
        label: nameOrCode,
        run: (u, _id, d) => org.createHoliday(d as CreateHolidayDto, u),
      },
      HOLIDAY_REMOVE: {
        dto: NoBody,
        withId: true,
        load: async (id) => row(await prisma.holiday.findUnique({ where: { id } })),
        label: nameOrCode,
        diff: (_b, c) => [{ field: 'isActive', before: c?.['isActive'] ?? true, after: false }],
        run: (_u, id) => org.deactivateHoliday(id as string),
      },
    };
  }
}

/** Level names, levels per vertical and designations: the write routes under `org.levels`. */
@Injectable()
export class OrgLevelsKind extends OpKind {
  readonly kind = 'ORG_LEVELS';
  readonly permission = 'org.levels';
  protected readonly ops: Record<string, Op>;

  constructor(prisma: PrismaService, levels: LevelsService) {
    super();
    const row = (v: unknown) => v as Row | null;
    this.ops = {
      LEVEL_RENAME: {
        dto: UpdateLevelDto,
        withId: true,
        load: async (id) => row(await prisma.level.findUnique({ where: { id } })),
        label: (b, c) => str(b['name']) || str(c?.['name']),
        run: (_u, id, d) => levels.renameLevel(id as string, d as UpdateLevelDto),
      },
      VERTICAL_LEVELS: {
        dto: PutVerticalLevelsDto,
        key: () => 'all',
        label: () => 'vertical-levels',
        // the rows the proposal touches, as they are now (a pair without a row is enabled, as in the service)
        loadFor: async (b) => {
          const items = ((b['items'] as Row[] | undefined) ?? []).map((i) => ({
            verticalId: i['verticalId'] as string,
            levelId: i['levelId'] as string,
          }));
          const rows = await prisma.verticalLevel.findMany({ where: { OR: items } });
          return { items: rows } as Row;
        },
        diff: (b, c) => {
          const now = new Map(
            ((c?.['items'] as Row[] | undefined) ?? []).map((r) => [
              `${r['verticalId']}:${r['levelId']}`,
              r,
            ]),
          );
          const norm = (i: Row, cur?: Row) => ({
            verticalId: i['verticalId'],
            levelId: i['levelId'],
            isEnabled: i['isEnabled'],
            displayName:
              i['displayName'] === undefined
                ? (cur?.['displayName'] ?? null)
                : (i['displayName'] ?? null),
          });
          const after = (b['items'] as Row[]).map((i) =>
            norm(i, now.get(`${i['verticalId']}:${i['levelId']}`)),
          );
          const before = (b['items'] as Row[]).map((i) => {
            const cur = now.get(`${i['verticalId']}:${i['levelId']}`);
            return {
              verticalId: i['verticalId'],
              levelId: i['levelId'],
              isEnabled: cur ? cur['isEnabled'] : true,
              displayName: cur?.['displayName'] ?? null,
            };
          });
          return listDiff('items', before, after);
        },
        run: (u, _id, d) => levels.putVerticalLevels(d as PutVerticalLevelsDto, u),
      },
      DESIGNATION_CREATE: {
        dto: CreateDesignationDto,
        key: (b) => `${str(b['verticalId'])}|${str(b['levelId'])}|${str(b['name']).toLowerCase()}`,
        label: nameOrCode,
        run: (u, _id, d) => levels.createDesignation(d as CreateDesignationDto, u),
      },
      DESIGNATION_UPDATE: {
        dto: UpdateDesignationDto,
        withId: true,
        load: async (id) => row(await prisma.designation.findUnique({ where: { id } })),
        label: nameOrCode,
        run: (_u, id, d) => levels.updateDesignation(id as string, d as UpdateDesignationDto),
      },
    };
  }
}

/** Create, edit, deactivate and branch-map employees: the write routes under `employees.manage`. */
@Injectable()
export class EmployeesKind extends OpKind {
  readonly kind = 'EMPLOYEES';
  readonly permission = 'employees.manage';
  protected readonly ops: Record<string, Op>;

  constructor(prisma: PrismaService, employees: EmployeesService) {
    super();
    const load = async (id: string) =>
      (await prisma.employee.findFirst({ where: { id, deletedAt: null } })) as Row | null;
    const loadWithBranches = async (id: string) => {
      const emp = await prisma.employee.findFirst({ where: { id, deletedAt: null } });
      if (!emp) return null;
      const branches = await prisma.employeeBranch.findMany({
        where: { employeeId: id },
        select: { branchId: true, isPrimary: true },
      });
      return { ...emp, branches } as Row;
    };
    this.ops = {
      EMPLOYEE_CREATE: {
        dto: CreateEmployeeDto,
        key: (b) => str(b['mobile']),
        label: nameOrCode,
        run: (u, _id, d) => employees.create(d as CreateEmployeeDto, u),
      },
      EMPLOYEE_UPDATE: {
        dto: UpdateEmployeeDto,
        withId: true,
        load,
        label: nameOrCode,
        run: (u, id, d) => employees.update(id as string, d as UpdateEmployeeDto, u),
      },
      EMPLOYEE_DEACTIVATE: {
        dto: DeactivateEmployeeDto,
        withId: true,
        load,
        label: nameOrCode,
        diff: (b, c) => [
          { field: 'status', before: c?.['status'], after: 'EXITED' },
          ...(b['reassignToEmployeeId']
            ? [{ field: 'reassignToEmployeeId', after: b['reassignToEmployeeId'] }]
            : []),
        ],
        run: (u, id, d) => employees.deactivate(id as string, d as DeactivateEmployeeDto, u),
      },
      EMPLOYEE_BRANCHES: {
        dto: PutEmployeeBranchesDto,
        withId: true,
        load: loadWithBranches,
        label: nameOrCode,
        diff: (b, c) => {
          const norm = (v: unknown) =>
            sortBy(
              ((v as Row[] | undefined) ?? []).map((i) => ({
                branchId: i['branchId'],
                isPrimary: i['isPrimary'],
              })),
              (i) => String(i.branchId),
            );
          return listDiff('branches', norm(c?.['branches']), norm(b['branches']));
        },
        run: (u, id, d) => employees.putBranches(id as string, d as PutEmployeeBranchesDto, u),
      },
    };
  }
}
