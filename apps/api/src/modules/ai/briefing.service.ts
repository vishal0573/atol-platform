import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { formatInTimeZone } from 'date-fns-tz';
import { I18nService } from 'nestjs-i18n';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ScopeService } from '../../common/scope';
import { AccessService } from '../auth/access.service';
import { SettingsService } from '../config/settings.service';
import { EmailAccess } from '../email/email-access.service';
import { OPEN_STATUSES } from '../enquiries/domain/enquiry.machine';
import { NotificationsService } from '../notifications/notifications.service';
import { ACTIVE_PLACEMENT } from '../placements/domain/placement.machine';
import { ACTIVE_TASK } from '../tasks/domain/task.machine';
import { AiService } from './ai.service';
import {
  BRIEFING_SCHEMA,
  BRIEFING_SYSTEM,
  BriefingFacts,
  BriefingOutput,
  briefingIsFaithful,
} from './features/briefing';

const TZ = 'Asia/Kolkata';

export interface BriefingContent extends BriefingOutput {
  refMap: Record<string, { type: string; id: string }>;
  facts: BriefingFacts;
}

/**
 * Daily briefing (M19 US-M19-05, ATOL-512). Facts are counted server side inside the reader's scope; the AI only
 * words them, and its text is dropped when it contains a number or reference that is not in the facts. When AI is
 * off, over budget or fails, the same facts are shown as a plain list (everything keeps working).
 */
@Injectable()
export class BriefingService {
  private readonly logger = new Logger(BriefingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly scope: ScopeService,
    private readonly access: AccessService,
    private readonly emailAccess: EmailAccess,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
    private readonly i18n: I18nService,
  ) {}

  private t(key: string, lang: string, args?: Record<string, unknown>): string {
    return this.i18n.translate(key, { lang, args }) as string;
  }

  private forDate(now = new Date()): Date {
    return new Date(`${formatInTimeZone(now, TZ, 'yyyy-MM-dd')}T00:00:00Z`);
  }

  async today(user: AuthUser, now = new Date()) {
    return this.prisma.aiBriefing.findUnique({
      where: { userId_forDate: { userId: user.id, forDate: this.forDate(now) } },
    });
  }

  /** Facts the reader is allowed to see (no rates or margins; counts and references only). */
  async facts(user: AuthUser, now = new Date()) {
    const refMap: BriefingContent['refMap'] = {};
    const taskWhere: Prisma.TaskWhereInput = {
      status: { in: [...ACTIVE_TASK] },
      ...(user.scope.company
        ? {}
        : user.scope.scope === 'OWN'
          ? { assigneeId: user.employeeId ?? '' }
          : { branchId: { in: user.scope.branchIds } }),
    };
    const [enq, pl, overdueTasks, tasks] = await Promise.all([
      this.prisma.enquiry.count({
        where: await this.scope.scoped(user, 'Enquiry', { status: { in: [...OPEN_STATUSES] } }),
      }),
      this.prisma.placement.count({
        where: await this.scope.scoped(user, 'Placement', {
          status: { in: [...ACTIVE_PLACEMENT] },
        }),
      }),
      this.prisma.task.count({ where: { ...taskWhere, overdue: true } }),
      this.prisma.task.findMany({
        where: { ...taskWhere, overdue: true },
        orderBy: [{ escalationLevel: 'desc' }, { dueAt: 'asc' }],
        take: 5,
        select: {
          id: true,
          type: true,
          escalationLevel: true,
          dueAt: true,
          enquiry: { select: { number: true } },
          placement: { select: { number: true } },
        },
      }),
    ]);
    const redItems: BriefingFacts['redItems'] = tasks.map((t, i) => {
      const ref = t.enquiry?.number ?? t.placement?.number ?? `TSK-${i + 1}`;
      refMap[ref] = { type: 'Task', id: t.id };
      return {
        ref,
        issue: `${t.type.toLowerCase().replace(/_/g, ' ')} overdue`,
        overdueMinutes: Math.max(0, Math.round((now.getTime() - t.dueAt.getTime()) / 60000)),
        level: t.escalationLevel,
      };
    });

    let unansweredEmails: BriefingFacts['unansweredEmails'] = [];
    let emailsOverdue = 0;
    let emailsDueToday = 0;
    if (user.permissions.has('email.inbox')) {
      const open = await this.emailAccess.threadWhere(user, {
        status: { in: ['NEW', 'IN_PROGRESS'] },
        noReplyNeeded: false,
        deletedAtSource: null,
        ...(user.scope.scope === 'OWN' ? { assignedToId: user.employeeId ?? '' } : {}),
      });
      const endOfDay = new Date(`${formatInTimeZone(now, TZ, 'yyyy-MM-dd')}T23:59:59+05:30`);
      const [overdue, dueToday, rows] = await Promise.all([
        this.prisma.emailThread.count({ where: { AND: [open, { overdue: true }] } }),
        this.prisma.emailThread.count({
          where: { AND: [open, { overdue: false, slaDueAt: { lte: endOfDay } }] },
        }),
        // Subjects are mail content: only from mailboxes that consented to AI, and only while the
        // email source is switched on (same gate as triage/summarise/draft). Counts carry no content.
        (await this.settings.get('ai.sources')).email
          ? this.prisma.emailThread.findMany({
              where: { AND: [open, { account: { aiConsent: true } }] },
              orderBy: [{ overdue: 'desc' }, { slaDueAt: 'asc' }],
              take: 5,
              select: { id: true, subject: true, lastInboundAt: true, createdAt: true },
            })
          : Promise.resolve([]),
      ]);
      emailsOverdue = overdue;
      emailsDueToday = dueToday;
      unansweredEmails = rows.map((r, i) => {
        const ref = `EML-${i + 1}`;
        refMap[ref] = { type: 'EmailThread', id: r.id };
        return {
          ref,
          subject: r.subject.slice(0, 80),
          waitingHours: Math.floor(
            (now.getTime() - (r.lastInboundAt ?? r.createdAt).getTime()) / 3_600_000,
          ),
        };
      });
    }
    const facts: BriefingFacts = {
      date: formatInTimeZone(now, TZ, 'yyyy-MM-dd'),
      openEnquiries: enq,
      openPlacements: pl,
      overdueTasks,
      redItems,
      unansweredEmails,
      emailsOverdue,
      emailsDueToday,
      unusualRates: [],
    };
    return { facts, refMap };
  }

  /** Same facts as plain lines (the AI-off path). */
  plain(facts: BriefingFacts, lang: 'en' | 'hi'): BriefingOutput {
    const t = (k: string, a?: Record<string, unknown>) => this.t(`ai.briefing.${k}`, lang, a);
    const count = facts.redItems.length + facts.emailsOverdue;
    const sections: BriefingOutput['sections'] = [];
    if (facts.redItems.length)
      sections.push({
        title: t('sec_now'),
        bullets: facts.redItems.map((r) => ({
          text: t('red_item', { ref: r.ref, issue: r.issue }),
          refs: [r.ref],
        })),
      });
    sections.push({
      title: t('sec_work'),
      bullets: [
        { text: t('open_enquiries', { n: facts.openEnquiries }), refs: [] },
        { text: t('open_placements', { n: facts.openPlacements }), refs: [] },
        { text: t('overdue_tasks', { n: facts.overdueTasks }), refs: [] },
      ],
    });
    sections.push({
      title: t('sec_email'),
      bullets: [
        { text: t('emails_overdue', { n: facts.emailsOverdue }), refs: [] },
        { text: t('emails_due_today', { n: facts.emailsDueToday }), refs: [] },
      ],
    });
    return {
      language: lang,
      headline: count ? t('headline', { count }) : t('headline_calm'),
      sections,
    };
  }

  /** Builds (or returns today's) briefing for one reader and notifies them. Never throws for AI problems. */
  async generate(user: AuthUser, opts: { force?: boolean; now?: Date } = {}) {
    const now = opts.now ?? new Date();
    if (!opts.force) {
      const existing = await this.today(user, now);
      if (existing) return existing;
    }
    const lang = user.language;
    const { facts, refMap } = await this.facts(user, now);
    let out: BriefingOutput | null = null;
    let source: 'AI' | 'PLAIN' = 'PLAIN';
    let requestId: string | null = null;
    const res = await this.ai.run({
      feature: 'summary.daily',
      system: `${BRIEFING_SYSTEM}\nlanguage: ${lang}`,
      content: JSON.stringify(facts),
      schema: BRIEFING_SCHEMA,
      maxTokens: 900,
      temperature: 0.2,
      source: 'none',
      userId: user.id,
      validate: (d) => briefingIsFaithful(d, facts),
    });
    if (res.ok) {
      out = { ...res.data, language: lang };
      source = 'AI';
      requestId = res.requestId;
    } else {
      this.logger.debug(`briefing falls back to plain: ${res.reason}`);
      out = this.plain(facts, lang);
    }
    const content: BriefingContent = {
      ...out,
      sections: out.sections,
      refMap,
      facts,
    };
    const forDate = this.forDate(now);
    const row = await this.prisma.aiBriefing.upsert({
      where: { userId_forDate: { userId: user.id, forDate } },
      create: {
        userId: user.id,
        forDate,
        language: lang,
        source,
        content: content as unknown as Prisma.InputJsonValue,
        aiRequestId: requestId,
      },
      update: {
        language: lang,
        source,
        content: content as unknown as Prisma.InputJsonValue,
        aiRequestId: requestId,
      },
    });
    await this.notifications.notify(
      { userIds: [user.id] },
      {
        type: 'ai.briefing',
        titleKey: 'notif.ai.briefing.title',
        bodyKey: 'notif.ai.briefing.body',
        params: { headline: out.headline },
        deepLink: '/briefing',
        dedupeKey: `ai:briefing:${user.id}:${formatInTimeZone(now, TZ, 'yyyy-MM-dd')}`,
      },
    );
    return row;
  }

  /** Morning job: every staff user holding `ai.briefing`. Idempotent per user and day. */
  async runAll(now = new Date()): Promise<number> {
    const cfg = await this.settings.get('ai.briefing');
    if (!cfg.enabled) return 0;
    const users = await this.prisma.user.findMany({
      where: {
        status: 'ACTIVE',
        type: 'STAFF',
        userRoles: {
          some: { role: { rolePermissions: { some: { permission: { code: 'ai.briefing' } } } } },
        },
      },
      select: { id: true },
    });
    let n = 0;
    for (const u of users) {
      try {
        const principal = await this.access.getJobPrincipal(u.id);
        if (!principal) continue;
        await this.generate(principal, { now });
        n++;
      } catch (e) {
        this.logger.warn(`briefing for ${u.id}: ${String(e)}`);
      }
    }
    return n;
  }

  async require(user: AuthUser) {
    const b = await this.today(user);
    if (!b) throw new AppException('NOT_FOUND');
    return b;
  }
}
