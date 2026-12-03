import { Injectable } from '@nestjs/common';
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { PrismaService } from '../../common/prisma/prisma.service';
import { LocationDirectory } from '../masters/domain/aliases';
import { AiService } from './ai.service';
import type { AiFailReason } from './ai.types';
import {
  buildExtractContent,
  EXTRACT_SCHEMA,
  EXTRACT_SYSTEM,
  ExtractContext,
  ExtractOutput,
} from './features/enquiry-extract';

const TZ = 'Asia/Kolkata';
const TYPE: Record<
  ExtractOutput['enquiry_type'],
  'SINGLE' | 'MULTIPLE' | 'RFQ' | 'CONTRACT' | null
> = {
  single_immediate: 'SINGLE',
  multiple_immediate: 'MULTIPLE',
  rfq_large: 'RFQ',
  contractual: 'CONTRACT',
  not_an_enquiry: null,
};
const PRIORITY = { normal: 'NORMAL', urgent: 'URGENT', critical: 'CRITICAL' } as const;
const EXCEL = /\.(xlsx?|csv)$/i;

export interface PrefillLine {
  originText: string | null;
  destinationText: string | null;
  routeId: string | null;
  vehicleTypeId: string | null;
  vehicleTypeText: string | null;
  qty: number | null;
  loadingAt: string | null;
  material: string | null;
  weightT: number | null;
  specialNeeds: string | null;
  evidence: string | null;
  /** Fields the form must show as "missing" (never guessed, US-M18-04 AC4). */
  missing: string[];
}

export interface EnquiryPrefill {
  type: 'SINGLE' | 'MULTIPLE' | 'RFQ' | 'CONTRACT' | null;
  priority: 'NORMAL' | 'URGENT' | 'CRITICAL';
  customerName: string | null;
  contract: { months: number | null; monthlyQty: number | null; startOn: string | null } | null;
  lines: PrefillLine[];
  missing: string[];
  confidence: number;
  notes: string | null;
  /** True when the model said it is not an enquiry at all. */
  notAnEnquiry: boolean;
}

/**
 * Turns the AI extraction of an email or pasted text into a form prefill (M19 US-M19-01, M18 US-M18-04). It only
 * returns suggestions: nothing is saved here, and fields that cannot be read stay empty and flagged.
 */
@Injectable()
export class EnquiryPrefillService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
  ) {}

  async build(
    ctx: Omit<ExtractContext, 'today' | 'vehicleTypes'>,
    opts: {
      userId?: string;
      entity?: { type: string; id: string };
      source: 'email' | 'none';
      sourceConsent?: boolean;
    },
  ): Promise<
    { ok: true; requestId: string; prefill: EnquiryPrefill } | { ok: false; reason: AiFailReason }
  > {
    const vehicleTypes = await this.prisma.vehicleType.findMany({
      where: { isActive: true },
      select: { id: true, name: true },
    });
    const now = new Date();
    const res = await this.ai.run({
      feature: ctx.source === 'email' ? 'email.extract' : 'enquiry.parse',
      system: EXTRACT_SYSTEM,
      content: buildExtractContent({
        ...ctx,
        today: formatInTimeZone(now, TZ, 'yyyy-MM-dd'),
        vehicleTypes: vehicleTypes.map((v) => v.name),
      }),
      schema: EXTRACT_SCHEMA,
      maxTokens: 1500,
      temperature: 0.1,
      source: opts.source,
      sourceConsent: opts.sourceConsent,
      userId: opts.userId,
      entity: opts.entity,
      mask: { keepVehicles: false },
    });
    if (!res.ok) return res;
    return {
      ok: true,
      requestId: res.requestId,
      prefill: await this.toPrefill(res.data, vehicleTypes, ctx.attachmentNames ?? [], now),
    };
  }

  private async toPrefill(
    d: ExtractOutput,
    vehicleTypes: { id: string; name: string }[],
    attachments: string[],
    now: Date,
  ): Promise<EnquiryPrefill> {
    const locs = await this.prisma.location.findMany({
      where: { isActive: true },
      select: { id: true, name: true, state: true, aliases: true, isActive: true },
    });
    const dir = new LocationDirectory(locs);
    const byName = new Map(vehicleTypes.map((v) => [v.name.toLowerCase(), v.id]));
    const pickLoc = (text?: string | null): string | null => {
      if (!text) return null;
      // "Delhi (Okhla)" -> try the whole text, then the part before the bracket
      const hits = dir.resolve(text);
      const first = hits.length ? hits : dir.resolve(text.replace(/\(.*\)/, '').trim());
      return first.length === 1 ? (first[0]?.id ?? null) : null;
    };

    let type = TYPE[d.enquiry_type];
    // RFQ or Excel attachment, or many lanes, suggests RFQ (US-M18-04 AC2); a person still decides
    if (
      type &&
      (attachments.some((a) => EXCEL.test(a)) || d.lines.length > 5) &&
      type !== 'CONTRACT'
    )
      type = 'RFQ';

    const lines: PrefillLine[] = [];
    for (const l of d.lines) {
      const originId = pickLoc(l.origin);
      const destId = pickLoc(l.destination);
      const route =
        originId && destId
          ? await this.prisma.route.findFirst({
              where: { originId, destinationId: destId, isActive: true },
              select: { id: true },
            })
          : null;
      const vehicleId = l.vehicle_type_match
        ? (byName.get(l.vehicle_type_match.toLowerCase()) ?? null)
        : null;
      let loadingAt: string | null = null;
      if (l.loading_date && /^\d{4}-\d{2}-\d{2}$/.test(l.loading_date)) {
        const t =
          l.loading_time && /^([01]\d|2[0-3]):[0-5]\d$/.test(l.loading_time)
            ? l.loading_time
            : '09:00';
        const at = fromZonedTime(`${l.loading_date}T${t}:00`, TZ);
        // dates in the past are rejected (doc 06 section 2 guardrails)
        if (!Number.isNaN(at.getTime()) && at > now) loadingAt = at.toISOString();
      }
      const missing: string[] = [];
      if (!route) missing.push('route');
      if (!vehicleId) missing.push('vehicleType');
      if (!l.quantity) missing.push('qty');
      if (!loadingAt) missing.push('loadingAt');
      lines.push({
        originText: l.origin ?? null,
        destinationText: l.destination ?? null,
        routeId: route?.id ?? null,
        vehicleTypeId: vehicleId,
        vehicleTypeText: l.vehicle_type_text ?? null,
        qty: l.quantity ?? null,
        loadingAt,
        material: l.material ?? null,
        weightT: l.weight_mt ?? null,
        specialNeeds: l.special_needs ?? null,
        evidence: l.evidence ?? null,
        missing,
      });
    }
    return {
      type,
      priority: PRIORITY[d.priority_hint ?? 'normal'],
      customerName: d.customer_name ?? null,
      contract: d.contract
        ? {
            months: d.contract.duration_months ?? null,
            monthlyQty: d.contract.expected_monthly_vehicles ?? null,
            startOn: d.contract.start_date ?? null,
          }
        : null,
      lines,
      missing: d.missing_fields,
      confidence: d.confidence,
      notes: d.notes ?? null,
      notAnEnquiry: d.enquiry_type === 'not_an_enquiry',
    };
  }
}
