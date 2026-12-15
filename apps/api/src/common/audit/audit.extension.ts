import { AuditAction, Prisma, PrismaClient } from '@prisma/client';
import type { ClsService } from 'nestjs-cls';

/**
 * Models whose writes are captured automatically (CREATE/UPDATE/DEACTIVATE with before/after).
 * Credential and token tables are deliberately excluded (their lifecycle is audited as LOGIN/LOGOUT events).
 */
export const AUDITED_MODELS: ReadonlySet<string> = new Set([
  'Zone',
  'Region',
  'Branch',
  'Holiday',
  'Vertical',
  'Level',
  'VerticalLevel',
  'Designation',
  'Employee',
  'EmployeeBranch',
  'BranchWorkingHour',
  'BranchCoverage',
  'Delegation',
  'Location',
  'Route',
  'RouteStop',
  'VehicleType',
  'Client',
  'ClientContact',
  'ReasonCode',
  'ListOption',
  'ImportBatch',
  'Role',
  'RolePermission',
  'RoleFieldGroup',
  'UserRole',
  'Vendor',
  'VendorContact',
  'OwnerBrokerLink',
  'VendorRoute',
  'Vehicle',
  'Driver',
  'OwnFleetStatusLog',
  'VehicleAvailability',
]);

const REDACTED_FIELDS = new Set(['passwordHash', 'tokenHash', 'codeHash', 'fcmToken']);

const SINGLE_WRITES = new Set(['create', 'update', 'delete', 'upsert']);
const BULK_WRITES = new Set(['createMany', 'updateMany', 'deleteMany']);

export interface AuditContext {
  actorId?: string;
  actorRole?: string;
  branchId?: string;
  ip?: string;
  device?: string;
  requestId?: string;
  reason?: string;
}

/** Reads the audit context placed in CLS by the auth guard / middleware. */
export function readAuditContext(cls: ClsService): AuditContext {
  const actor = cls.get<{ id?: string; role?: string; branchId?: string } | undefined>('actor');
  return {
    actorId: actor?.id,
    actorRole: actor?.role,
    branchId: actor?.branchId,
    ip: cls.get<string | undefined>('ip'),
    device: cls.get<string | undefined>('device'),
    requestId: cls.isActive() ? cls.getId() : undefined,
    reason: cls.get<string | undefined>('reason'),
  };
}

/** JSON-safe, redacted snapshot of a row (Date -> ISO, BigInt -> string, secrets removed). */
export function snapshot(row: unknown): Prisma.InputJsonValue | undefined {
  if (row === null || row === undefined) return undefined;
  return JSON.parse(
    JSON.stringify(row, (key, value) => {
      if (REDACTED_FIELDS.has(key)) return '[redacted]';
      return typeof value === 'bigint' ? value.toString() : value;
    }),
  ) as Prisma.InputJsonValue;
}

function delegate(client: unknown, model: string): any {
  return (client as any)[model.charAt(0).toLowerCase() + model.slice(1)];
}

function isUuid(v: unknown): v is string {
  return (
    typeof v === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
  );
}

/**
 * Prisma client extension (ATOL-109): for audited models, create/update/delete/upsert run inside one
 * transaction together with the append-only audit_log insert, so there is never a change without an audit row.
 * Hard deletes are recorded as DEACTIVATE with the full `before` image.
 */
export function createAuditedClient(base: PrismaClient, cls: ClsService) {
  return base.$extends({
    name: 'atol-audit',
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const audited = AUDITED_MODELS.has(model);
          if (!audited || (!SINGLE_WRITES.has(operation) && !BULK_WRITES.has(operation))) {
            return query(args);
          }
          const ctx = readAuditContext(cls);
          return base.$transaction(async (tx) => {
            const d = delegate(tx, model);
            const a = args as any;
            let before: unknown;
            if (operation === 'update' || operation === 'delete' || operation === 'upsert') {
              before = await d.findUnique({ where: a.where });
            }
            const result = await d[operation](a);

            let action: AuditAction = 'UPDATE';
            if (
              operation === 'create' ||
              (operation === 'upsert' && !before) ||
              operation === 'createMany'
            ) {
              action = 'CREATE';
            } else if (operation === 'delete' || operation === 'deleteMany') {
              action = 'DEACTIVATE';
            }
            const isBulk = BULK_WRITES.has(operation);
            const row = result as { id?: unknown } | null;
            await tx.auditLog.create({
              data: {
                actorId: isUuid(ctx.actorId) ? ctx.actorId : null,
                actorRole: ctx.actorRole ?? null,
                action,
                entity: model,
                entityId: !isBulk && isUuid(row?.id) ? row.id : null,
                branchId: isUuid(ctx.branchId) ? ctx.branchId : null,
                before: snapshot(before),
                after: isBulk
                  ? snapshot({
                      operation,
                      count: (result as { count?: number })?.count,
                      where: a.where,
                      data: a.data,
                    })
                  : operation === 'delete'
                    ? undefined
                    : snapshot(result),
                reason: ctx.reason?.slice(0, 300) ?? null,
                ip: ctx.ip?.slice(0, 45) ?? null,
                device: ctx.device?.slice(0, 120) ?? null,
                requestId: ctx.requestId?.slice(0, 40) ?? null,
              },
            });
            return result;
          });
        },
      },
    },
  });
}

export type AuditedClient = ReturnType<typeof createAuditedClient>;
