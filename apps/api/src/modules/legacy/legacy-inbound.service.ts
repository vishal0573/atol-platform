import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { InboundEntity, MAX_LOGGED_ERRORS } from './legacy.constants';

export interface RowError {
  ref: string;
  code: string;
  message: string;
}
export interface ApplyResult {
  total: number;
  ok: number;
  failed: number;
  errors: RowError[];
}

const text = (max: number) => z.string().trim().min(1).max(max);
const optText = (max: number) =>
  z.preprocess(
    (v) => (v === '' || v === null ? undefined : v),
    z.string().trim().min(1).max(max).optional(),
  );
const when = z.preprocess(
  (v) => (v === '' || v === null ? undefined : v),
  z.coerce.date().optional(),
);

const outstandingItem = z
  .object({
    externalId: optText(80),
    clientCode: optText(20),
    gstin: optText(15),
    outstandingPaise: z.coerce.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
    asOf: when,
  })
  .refine((v) => v.externalId || v.clientCode || v.gstin, { message: 'NO_CLIENT_KEY' });

const customerItem = z.object({
  externalId: text(80),
  clientCode: optText(20),
  gstin: optText(15),
  name: text(150),
});

const consumedItem = z.object({
  tokenSha256: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[0-9a-f]{64}$/),
  legacyRef: text(80),
  consumedAt: when,
});

const SCHEMAS = {
  outstanding: outstandingItem,
  customers: customerItem,
  consumed_tokens: consumedItem,
} as const;

/** snake_case CSV headers and camelCase API keys both arrive; handlers see camelCase. */
export function camelKeys(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    out[k.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase())] = v;
  }
  return out;
}

/**
 * Applies inbound records from the legacy system (ADR-009 section 3). Row by row: a bad row is logged and skipped, good rows
 * are kept, and every handler is idempotent (same input twice = same state) because a retried or replayed run must be safe.
 * Only mapped fields are read; anything else the legacy feed carries (earnings, FDs, assets) is dropped (R-36).
 */
@Injectable()
export class LegacyInboundService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async apply(entity: InboundEntity, items: Record<string, unknown>[]): Promise<ApplyResult> {
    const result: ApplyResult = { total: items.length, ok: 0, failed: 0, errors: [] };
    const schema = SCHEMAS[entity];
    for (let i = 0; i < items.length; i++) {
      const raw = camelKeys(items[i]!);
      const ref = String(
        raw['externalId'] ?? raw['clientCode'] ?? raw['legacyRef'] ?? `#${i + 1}`,
      ).slice(0, 80);
      const parsed = schema.safeParse(raw);
      if (!parsed.success) {
        this.fail(result, ref, 'INVALID', parsed.error.issues[0]?.message ?? 'invalid');
        continue;
      }
      try {
        const code = await this.one(entity, parsed.data as never);
        if (code) this.fail(result, ref, code, code);
        else result.ok++;
      } catch (e) {
        this.fail(result, ref, 'ERROR', (e as Error).message);
      }
    }
    if (result.ok) {
      await this.audit.record({
        action: 'UPDATE',
        entity: `Legacy:${entity}`,
        actorRole: 'LEGACY',
        after: { ok: result.ok, failed: result.failed },
      });
    }
    return result;
  }

  private fail(r: ApplyResult, ref: string, code: string, message: string) {
    r.failed++;
    if (r.errors.length < MAX_LOGGED_ERRORS)
      r.errors.push({ ref, code, message: message.slice(0, 120) });
  }

  /** Returns an error code, or null when applied. */
  private one(entity: InboundEntity, item: never): Promise<string | null> {
    switch (entity) {
      case 'outstanding':
        return this.outstanding(item as z.infer<typeof outstandingItem>);
      case 'customers':
        return this.customer(item as z.infer<typeof customerItem>);
      case 'consumed_tokens':
        return this.consumed(item as z.infer<typeof consumedItem>);
    }
  }

  private async resolveClient(
    externalId?: string,
    clientCode?: string,
    gstin?: string,
  ): Promise<string | null> {
    if (externalId) {
      const ref = await this.prisma.legacyExternalRef.findUnique({
        where: { entity_externalId: { entity: 'customers', externalId } },
      });
      if (ref) return ref.localId;
    }
    const or = [
      ...(clientCode ? [{ code: clientCode }] : []),
      ...(gstin ? [{ gstin: gstin.toUpperCase() }] : []),
    ];
    if (!or.length) return null;
    const c = await this.prisma.client.findFirst({
      where: { OR: or, deletedAt: null },
      select: { id: true },
    });
    return c?.id ?? null;
  }

  private async link(entity: string, externalId: string, localId: string) {
    await this.prisma.legacyExternalRef.upsert({
      where: { entity_externalId: { entity, externalId } },
      create: { entity, externalId, localId },
      update: { localId },
    });
  }

  private async outstanding(i: z.infer<typeof outstandingItem>): Promise<string | null> {
    const id = await this.resolveClient(i.externalId, i.clientCode, i.gstin);
    if (!id) return 'CLIENT_NOT_FOUND';
    const asOf = i.asOf ?? new Date();
    const cur = await this.prisma.client.findUnique({
      where: { id },
      select: { outstandingSyncedAt: true },
    });
    // an older snapshot replayed after a newer one must not win (replays, out-of-order retries)
    if (cur?.outstandingSyncedAt && cur.outstandingSyncedAt > asOf) return null;
    await this.prisma.client.update({
      where: { id },
      data: { outstandingPaise: BigInt(i.outstandingPaise), outstandingSyncedAt: asOf },
    });
    if (i.externalId) await this.link('customers', i.externalId, id);
    return null;
  }

  private async customer(i: z.infer<typeof customerItem>): Promise<string | null> {
    const found = await this.resolveClient(i.externalId, i.clientCode, i.gstin);
    if (found) {
      await this.link('customers', i.externalId, found);
      return null;
    }
    const created = await this.prisma.client.create({
      data: { name: i.name, code: i.clientCode ?? null, gstin: i.gstin?.toUpperCase() ?? null },
      select: { id: true },
    });
    await this.link('customers', i.externalId, created.id);
    return null;
  }

  private async consumed(i: z.infer<typeof consumedItem>): Promise<string | null> {
    const t = await this.prisma.placementToken.findUnique({
      where: { tokenSha256: i.tokenSha256 },
    });
    if (!t) return 'TOKEN_NOT_FOUND';
    if (t.status === 'CONSUMED') return t.legacyRef === i.legacyRef ? null : 'TOKEN_USED_OTHER_REF';
    if (t.status !== 'ISSUED') return 'TOKEN_' + t.status;
    const r = await this.prisma.placementToken.updateMany({
      where: { id: t.id, status: 'ISSUED' },
      data: {
        status: 'CONSUMED',
        consumedAt: i.consumedAt ?? new Date(),
        legacyRef: i.legacyRef,
        useCount: { increment: 1 },
      },
    });
    return r.count === 1 ? null : 'TOKEN_USED_OTHER_REF';
  }
}
