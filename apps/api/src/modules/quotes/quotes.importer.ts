import type { AuthUser } from '../../common/auth-user';
import type { PrismaService } from '../../common/prisma/prisma.service';
import { normalizeMobile } from '../../common/validation/indian-formats';
import type { SettingsService } from '../config/settings.service';
import type { CommitResult, Importer, ParsedRow } from '../imports/import.types';
import { RowCheck, firstSeen } from '../imports/importers/helpers';
import { QUOTABLE_ENQUIRY, QUOTABLE_PLACEMENT, evaluateDeadline } from './domain/quote.rules';
import type { QuotesService } from './quotes.service';

/**
 * Bridge set by `QuotesModule` at start-up: importers are plain objects of the generic import framework, the quote
 * rules live in services. Rows are validated against the same facts the quote write path enforces (recipient,
 * blacklist, deadline policy, RFQ rule) so a clean preview commits.
 */
export const quoteImportBridge: { service?: QuotesService; settings?: SettingsService } = {};

export interface QuoteRow {
  placementId?: string;
  enquiryId?: string;
  enquiryLineId?: string;
  vendorId: string;
  ratePaise: number;
  qtyAvailable?: number;
  availability: 'NOW' | 'FROM_DATE' | 'NOT_AVAILABLE';
  availableAt?: Date;
  remarks?: string;
}

interface Req {
  kind: 'placement' | 'enquiry';
  id: string;
  number: string;
  deadline: Date | null;
  selectionStarted: boolean;
  lines: Map<number, string>;
  qty: Map<string, number>;
  vendors: Set<string>;
}

interface Ctx {
  requirements: Map<string, Req>;
  vendorByKey: Map<string, { id: string; firm: string; ok: boolean; blocked: boolean }>;
  existing: Map<string, { id: string; label: string }>;
  seen: Map<string, number>;
  policy: 'REJECT' | 'ACCEPT_FLAGGED' | 'ACCEPT_UNTIL_SELECTION';
  maxPaise: number;
  canOverrideLate: boolean;
  actor: { id: string; employeeId?: string };
}

const AVAILABILITY = ['NOW', 'FROM_DATE', 'NOT_AVAILABLE'] as const;

export const quotesImporter: Importer<QuoteRow, Ctx> = {
  type: 'quotes',
  batchType: 'QUOTES',
  permission: 'quotes.assist',
  loadOrder: 20,
  columns: [
    { key: 'requirement_number', required: true, example: 'PLC-2026-000123' },
    { key: 'line_no', required: false, example: '1' },
    { key: 'vendor', required: true, example: 'SV-BRK-1' },
    { key: 'rate_rupees', required: true, example: '24500' },
    { key: 'qty', required: false, example: '2' },
    { key: 'availability', required: false, example: 'NOW', allowed: AVAILABILITY },
    { key: 'available_at', required: false, example: '2026-12-05 08:00' },
    { key: 'remarks', required: false, example: 'Diesel included' },
  ],
  prerequisites: [],

  async prepare(prisma: PrismaService, user?: AuthUser): Promise<Ctx> {
    const settings = quoteImportBridge.settings as SettingsService;
    const [placements, enquiries] = await Promise.all([
      prisma.placement.findMany({
        where: { deletedAt: null, status: { in: [...QUOTABLE_PLACEMENT] } },
        select: {
          id: true,
          number: true,
          qtyRequired: true,
          quoteDeadlineAt: true,
          deadlineAt: true,
          status: true,
          requirementRecipients: {
            where: { kind: 'VENDOR', deliveryStatus: { not: 'SUPPRESSED' } },
            select: { vendorId: true },
          },
        },
      }),
      prisma.enquiry.findMany({
        where: {
          deletedAt: null,
          status: { in: [...QUOTABLE_ENQUIRY] },
          type: { in: ['SINGLE', 'MULTIPLE'] },
          duration: 'IMMEDIATE',
        },
        select: {
          id: true,
          number: true,
          quoteDeadlineAt: true,
          enquiryLines: { select: { id: true, lineNo: true, qty: true } },
          requirementRecipients: {
            where: { kind: 'VENDOR', deliveryStatus: { not: 'SUPPRESSED' } },
            select: { vendorId: true },
          },
        },
      }),
    ]);
    const requirements = new Map<string, Req>();
    for (const p of placements) {
      requirements.set(p.number, {
        kind: 'placement',
        id: p.id,
        number: p.number,
        deadline: p.quoteDeadlineAt ?? p.deadlineAt ?? null,
        selectionStarted: ['VENDOR_SELECTED', 'PARTIALLY_PLACED'].includes(p.status),
        lines: new Map(),
        qty: new Map([[p.id, p.qtyRequired]]),
        vendors: new Set(p.requirementRecipients.map((r) => r.vendorId as string)),
      });
    }
    for (const e of enquiries) {
      requirements.set(e.number, {
        kind: 'enquiry',
        id: e.id,
        number: e.number,
        deadline: e.quoteDeadlineAt ?? null,
        selectionStarted: false,
        lines: new Map(e.enquiryLines.map((l) => [l.lineNo, l.id])),
        qty: new Map(e.enquiryLines.map((l) => [l.id, l.qty])),
        vendors: new Set(e.requirementRecipients.map((r) => r.vendorId as string)),
      });
    }
    const vendorIds = new Set<string>();
    requirements.forEach((r) => r.vendors.forEach((v) => vendorIds.add(v)));
    const vendors = await prisma.vendor.findMany({
      where: { id: { in: [...vendorIds] }, deletedAt: null },
      select: {
        id: true,
        code: true,
        firm: true,
        status: true,
        isActive: true,
        vendorContacts: { select: { mobile: true } },
      },
    });
    const blocked = new Set(
      (
        await prisma.blacklistEntry.findMany({
          where: {
            entityType: { in: ['VENDOR', 'OWNER'] },
            entityId: { in: vendors.map((v) => v.id) },
            active: true,
            effectiveFrom: { lte: new Date() },
            OR: [{ until: null }, { until: { gt: new Date() } }],
          },
          select: { entityId: true },
        })
      ).map((b) => b.entityId),
    );
    const vendorByKey: Ctx['vendorByKey'] = new Map();
    for (const v of vendors) {
      const rec = {
        id: v.id,
        firm: v.firm,
        ok: v.status === 'ACTIVE' && v.isActive,
        blocked: blocked.has(v.id) || v.status === 'BLACKLISTED',
      };
      if (v.code) vendorByKey.set(v.code.toLowerCase(), rec);
      for (const c of v.vendorContacts) {
        const m = normalizeMobile(c.mobile);
        if (m) vendorByKey.set(m, rec);
      }
    }
    const live = await prisma.quote.findMany({
      where: { status: { in: ['SUBMITTED', 'WITHDRAWN', 'DECLINED'] } },
      select: { id: true, vendorId: true, placementId: true, enquiryLineId: true, ratePaise: true },
    });
    const existing = new Map<string, { id: string; label: string }>();
    for (const q of live) {
      existing.set(`${q.vendorId}:${q.placementId ?? q.enquiryLineId}`, {
        id: q.id,
        label: `${Number(q.ratePaise) / 100}`,
      });
    }
    return {
      requirements,
      vendorByKey,
      existing,
      seen: new Map(),
      policy: await settings.get('quote.lateQuotePolicy'),
      maxPaise: await settings.get('quote.maxRatePaise'),
      canOverrideLate: !!user?.permissions.has('quotes.late'),
      actor: { id: user?.id ?? '', employeeId: user?.employeeId },
    };
  },

  validateRow(ctx, raw, rowNo): ParsedRow<QuoteRow> {
    const c = new RowCheck<QuoteRow>(rowNo, raw);
    const number = c.required('requirement_number', 30).toUpperCase();
    const vendorText = c.required('vendor', 40);
    const rupees = c.number('rate_rupees', 1, 1_000_000_000);
    const qty = c.number('qty', 1, 500);
    const availability = c.oneOf('availability', AVAILABILITY, false) ?? 'NOW';
    const availableAtText = c.get('available_at');
    const lineNo = c.number('line_no', 1, 99);
    let availableAt: Date | undefined;
    if (availableAtText) {
      const d = new Date(availableAtText);
      if (Number.isNaN(d.getTime())) c.fail('available_at', 'INVALID_FORMAT');
      else availableAt = d;
    }
    if (availability === 'FROM_DATE' && !availableAt && !availableAtText)
      c.fail('available_at', 'REQUIRED');
    if (qty !== undefined && !Number.isInteger(qty)) c.fail('qty', 'INVALID_NUMBER');
    const ratePaise = rupees === undefined ? undefined : Math.round(rupees * 100);
    if (ratePaise !== undefined && ratePaise > ctx.maxPaise)
      c.fail('rate_rupees', 'OUT_OF_RANGE', { min: 1, max: Math.floor(ctx.maxPaise / 100) });

    const req = number ? ctx.requirements.get(number) : undefined;
    if (number && !req) c.fail('requirement_number', 'REQUIREMENT_NOT_OPEN', { value: number });
    let lineId: string | undefined;
    if (req?.kind === 'enquiry') {
      if (lineNo !== undefined) {
        lineId = req.lines.get(lineNo);
        if (!lineId) c.fail('line_no', 'LINE_NOT_FOUND', { value: lineNo });
      } else if (req.lines.size === 1) lineId = [...req.lines.values()][0];
      else c.fail('line_no', 'REQUIRED');
    }
    const key = vendorText.toLowerCase();
    const vendor = vendorText
      ? (ctx.vendorByKey.get(key) ?? ctx.vendorByKey.get(normalizeMobile(vendorText) ?? ''))
      : undefined;
    if (vendorText && !vendor) {
      c.fail('vendor', 'VENDOR_NOT_FOUND', { value: vendorText });
    } else if (vendor && req) {
      if (vendor.blocked) c.fail('vendor', 'VENDOR_BLACKLISTED', { value: vendor.firm });
      else if (!vendor.ok) c.fail('vendor', 'VENDOR_INACTIVE', { value: vendor.firm });
      else if (!req.vendors.has(vendor.id))
        c.fail('vendor', 'VENDOR_NOT_RECIPIENT', { value: vendor.firm, number });
    }
    if (req) {
      const dl = evaluateDeadline({
        now: new Date(),
        deadline: req.deadline,
        policy: ctx.policy,
        selectionStarted: req.selectionStarted,
        canOverride: ctx.canOverrideLate,
      });
      if (!dl.allowed) c.fail('requirement_number', 'DEADLINE_PASSED', { value: number });
      else if (dl.late) c.warn('requirement_number', 'LATE_QUOTE', { value: number });
    }

    let duplicateOf: ParsedRow['duplicateOf'];
    if (req && vendor) {
      const lineKey = `${vendor.id}:${req.kind === 'placement' ? req.id : lineId}`;
      const earlier = firstSeen(ctx.seen, lineKey, rowNo);
      if (earlier !== undefined) c.fail('vendor', 'DUPLICATE_IN_FILE', { row: earlier });
      const hit = ctx.existing.get(lineKey);
      if (hit) duplicateOf = { id: hit.id, label: hit.label };
    }
    const data: QuoteRow | undefined =
      req && vendor && ratePaise !== undefined
        ? {
            ...(req.kind === 'placement'
              ? { placementId: req.id }
              : { enquiryId: req.id, enquiryLineId: lineId }),
            vendorId: vendor.id,
            ratePaise,
            qtyAvailable: qty,
            availability,
            availableAt,
            remarks: c.optional('remarks', 500),
          }
        : undefined;
    return c.result(data, duplicateOf);
  },

  async commit(_tx, ctx, rows, { onDuplicate }): Promise<CommitResult> {
    const svc = quoteImportBridge.service as QuotesService;
    let created = 0;
    let updated = 0;
    let skipped = 0;
    // Quote writes carry their own transaction, audit rows and socket hints; rows were validated just before.
    for (const r of rows) {
      if (r.duplicateOf && onDuplicate === 'skip') {
        skipped++;
        continue;
      }
      const res = await svc.importRow(r.data as QuoteRow, {
        id: ctx.actor.id,
        employeeId: ctx.actor.employeeId,
        canOverrideLate: ctx.canOverrideLate,
      });
      if (res.created) created++;
      else if (res.revised) updated++;
      else skipped++;
    }
    return { created, updated, skipped, audit: [] };
  },
};
