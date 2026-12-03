import { Injectable } from '@nestjs/common';
import type { FollowUpKind } from '@prisma/client';
import { formatInTimeZone } from 'date-fns-tz';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ScopeService } from '../../common/scope';
import { AiService } from '../ai/ai.service';
import { PROMISE_SCHEMA, PROMISE_SYSTEM } from '../ai/features/promises';
import { SettingsService } from '../config/settings.service';
import { FollowupsService } from '../followups/followups.service';
import { detectPromisesByRule } from './domain/promise-rules';

const TZ = 'Asia/Kolkata';

const KIND: Record<string, FollowUpKind> = {
  send_rate: 'PROMISED_RATE',
  call_back: 'CALLBACK',
};

export interface PromiseSuggestion {
  what: string;
  dueAt: string | null;
  dueText: string | null;
  promiseType: string;
  span: string;
  confidence: number;
  source: 'AI' | 'RULE';
}

/**
 * Promise tracking (ATOL-621, design 06 section 10). Only text the signed-in staff member wrote is read. Detected
 * promises are suggestions; a follow-up exists only after the person confirms (`confirm`). With AI off a small rule
 * set still finds "in 30 minutes" and "by 5 pm".
 */
@Injectable()
export class PromisesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly ai: AiService,
    private readonly settings: SettingsService,
    private readonly followups: FollowupsService,
    private readonly audit: AuditService,
  ) {}

  async detect(
    dto: { text: string; channel: 'email' | 'whatsapp'; sentAt?: string; enquiryId?: string },
    user: AuthUser,
  ) {
    const flags = await this.settings.get('ai.extras');
    if (!flags.promises) throw new AppException('AI_DISABLED');
    if (!user.employeeId) throw new AppException('FORBIDDEN');
    const sentAt = dto.sentAt ? new Date(dto.sentAt) : new Date();
    const now = Date.now();
    let suggestions: PromiseSuggestion[] = [];
    let aiUsed = false;
    let requestId: string | undefined;

    const res = await this.ai.run({
      feature: 'promise.detect',
      system: PROMISE_SYSTEM,
      content: JSON.stringify({
        direction: 'outgoing',
        channel: dto.channel,
        message_text: dto.text,
        sent_at: formatInTimeZone(sentAt, TZ, "yyyy-MM-dd'T'HH:mm:ssxxx"),
        author: { role: user.roles[0] ?? 'staff' },
        working_hours: { start: '09:30', end: '18:30' },
      }),
      schema: PROMISE_SCHEMA,
      maxTokens: 600,
      temperature: 0.1,
      source: dto.channel,
      sourceConsent: true,
      userId: user.id,
      mask: { keepVehicles: true },
    });
    if (res.ok) {
      aiUsed = true;
      requestId = res.requestId;
      suggestions = res.data.promises
        .map((p) => ({
          what: p.what,
          dueAt:
            p.due_at && !Number.isNaN(Date.parse(p.due_at))
              ? new Date(p.due_at).toISOString()
              : null,
          dueText: p.due_text ?? null,
          promiseType: p.promise_type ?? 'other',
          span: p.span,
          confidence: Math.min(p.confidence, p.due_confidence),
          source: 'AI' as const,
        }))
        // past due times are dropped (design 06 section 10 guardrails)
        .filter((p) => !p.dueAt || new Date(p.dueAt).getTime() > now);
    } else {
      suggestions = detectPromisesByRule(dto.text, sentAt)
        .filter((h) => h.dueAt.getTime() > now)
        .map((h) => ({
          what: h.what,
          dueAt: h.dueAt.toISOString(),
          dueText: h.span,
          promiseType: 'other',
          span: h.span,
          confidence: h.confidence,
          source: 'RULE' as const,
        }));
    }
    return {
      data: suggestions,
      aiUsed,
      requestId,
      note: 'Suggestions only: nothing is created until you confirm.',
    };
  }

  /** The person confirmed one suggestion: a follow-up for them (source PROMISE) with the reminder jobs. */
  async confirm(
    dto: {
      what: string;
      dueAt: string;
      promiseType?: string;
      enquiryId?: string;
      confirmPast?: boolean;
      requestId?: string;
    },
    user: AuthUser,
  ) {
    const flags = await this.settings.get('ai.extras');
    if (!flags.promises) throw new AppException('AI_DISABLED');
    if (!user.employeeId) throw new AppException('FORBIDDEN');
    const dueAt = new Date(dto.dueAt);
    if (dueAt.getTime() < Date.now() - 60_000 && !dto.confirmPast)
      throw new AppException('CONFIRMATION_REQUIRED', { reason: 'DUE_IN_PAST' });
    let clientId: string | undefined;
    let enquiryId: string | undefined;
    if (dto.enquiryId) {
      const e = await this.scope.requireVisible(
        user,
        'Enquiry',
        (where) => this.prisma.enquiry.findFirst({ where, select: { id: true, clientId: true } }),
        { id: dto.enquiryId, deletedAt: null },
      );
      enquiryId = e.id;
      clientId = e.clientId;
    }
    const row = await this.followups.createFor({
      ownerEmployeeId: user.employeeId,
      kind: KIND[dto.promiseType ?? ''] ?? 'OTHER',
      dueAt,
      note: dto.what,
      clientId,
      enquiryId,
      source: 'PROMISE',
      actorId: user.id,
    });
    if (dto.requestId) await this.ai.markOutcome(dto.requestId, 'ACCEPTED');
    await this.audit.record({
      action: 'APPROVE',
      entity: 'FollowUp',
      entityId: row.id,
      actorId: user.id,
      after: { promiseConfirmed: true },
    });
    return { followUpId: row.id, dueAt: row.dueAt, kind: row.kind };
  }
}
