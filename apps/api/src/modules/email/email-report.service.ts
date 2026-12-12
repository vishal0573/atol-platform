import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { addDays, differenceInMinutes } from 'date-fns';
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { createTransport } from 'nodemailer';
import type { AuthUser } from '../../common/auth-user';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { Env } from '../../config/env.schema';
import { AccessService } from '../auth/access.service';
import { SettingsService } from '../config/settings.service';
import { NotificationsService } from '../notifications/notifications.service';
import { I18nService } from 'nestjs-i18n';
import { median } from './domain/median';
import { EmailAccess } from './email-access.service';
import { REPORT_ROW_CAP } from '../../common/dto/query-caps';

const TZ = 'Asia/Kolkata';
const OPEN = ['NEW', 'IN_PROGRESS'] as const;

export interface ScorecardRow {
  employeeId: string;
  name: string;
  branchId: string | null;
  received: number;
  replied: number;
  repliedWithinSla: number;
  unanswered: number;
  overdue: number;
  medianFirstReplyMin: number | null;
  pausedMin: number;
}

export const dayRange = (isoDate: string): { from: Date; to: Date } => {
  const from = fromZonedTime(`${isoDate}T00:00:00`, TZ);
  return { from, to: addDays(from, 1) };
};

export const todayIst = (now = new Date()) => formatInTimeZone(now, TZ, 'yyyy-MM-dd');

/** Daily email summary and per-owner scorecard (M18 US-M18-11, 12; ATOL-505). Counts are server-side and scope-filtered. */
@Injectable()
export class EmailReportService {
  private readonly logger = new Logger(EmailReportService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: EmailAccess,
    private readonly accessSvc: AccessService,
    private readonly notifications: NotificationsService,
    private readonly settings: SettingsService,
    private readonly config: ConfigService<Env, true>,
    private readonly i18n: I18nService,
  ) {}

  // ------------------------------------------------------------------ scorecard

  /** One row per thread owner inside `where`; range filters the received and replied counts. */
  async compute(
    where: Prisma.EmailThreadWhereInput,
    from: Date,
    to: Date,
  ): Promise<ScorecardRow[]> {
    const threads = await this.prisma.emailThread.findMany({
      take: REPORT_ROW_CAP,
      where: {
        AND: [
          where,
          { assignedToId: { not: null }, noReplyNeeded: false },
          {
            OR: [
              { createdAt: { gte: from, lt: to } },
              { firstRespondedAt: { gte: from, lt: to } },
              { status: { in: [...OPEN] } },
            ],
          },
        ],
      },
      select: {
        assignedToId: true,
        assignedTo: { select: { name: true, homeBranchId: true } },
        status: true,
        overdue: true,
        createdAt: true,
        slaStartedAt: true,
        slaDueAt: true,
        firstRespondedAt: true,
        pausedTotalSec: true,
      },
    });
    const by = new Map<string, ScorecardRow & { waits: number[] }>();
    for (const t of threads) {
      const id = t.assignedToId as string;
      const r =
        by.get(id) ??
        ({
          employeeId: id,
          name: t.assignedTo?.name ?? '',
          branchId: t.assignedTo?.homeBranchId ?? null,
          received: 0,
          replied: 0,
          repliedWithinSla: 0,
          unanswered: 0,
          overdue: 0,
          medianFirstReplyMin: null,
          pausedMin: 0,
          waits: [],
        } as ScorecardRow & { waits: number[] });
      if (t.createdAt >= from && t.createdAt < to) r.received++;
      if (t.firstRespondedAt && t.firstRespondedAt >= from && t.firstRespondedAt < to) {
        r.replied++;
        if (t.slaDueAt && t.firstRespondedAt <= t.slaDueAt) r.repliedWithinSla++;
        r.waits.push(differenceInMinutes(t.firstRespondedAt, t.slaStartedAt ?? t.createdAt));
        r.pausedMin += Math.round(t.pausedTotalSec / 60);
      }
      if ((OPEN as readonly string[]).includes(t.status)) {
        r.unanswered++;
        if (t.overdue) r.overdue++;
      }
      by.set(id, r);
    }
    return [...by.values()]
      .map(({ waits, ...r }) => ({ ...r, medianFirstReplyMin: median(waits) }))
      .sort((a, b) => b.overdue - a.overdue || a.name.localeCompare(b.name));
  }

  async scorecard(
    q: { from?: string; to?: string; branchId?: string; employeeId?: string },
    user: AuthUser,
  ) {
    const to = dayRange(q.to ?? todayIst()).to;
    const from = dayRange(q.from ?? todayIst(addDays(new Date(), -30))).from;
    const filters: Prisma.EmailThreadWhereInput[] = [];
    if (q.employeeId) filters.push({ assignedToId: q.employeeId });
    if (q.branchId) filters.push({ assignedTo: { homeBranchId: q.branchId } });
    const where = await this.access.threadWhere(user, { AND: filters });
    return { from, to, rows: await this.compute(where, from, to) };
  }

  /** Stored nightly rows (history). */
  async scorecardDaily(
    q: { from?: string; to?: string; branchId?: string; employeeId?: string },
    user: AuthUser,
  ) {
    const from = dayRange(q.from ?? todayIst(addDays(new Date(), -30))).from;
    const to = dayRange(q.to ?? todayIst()).to;
    const visible = await this.access.threadWhere(user, {});
    const owners = await this.prisma.emailThread.findMany({
      where: visible,
      distinct: ['assignedToId'],
      select: { assignedToId: true },
    });
    const ids = owners.map((o) => o.assignedToId).filter((x): x is string => !!x);
    return this.prisma.emailScorecardDaily.findMany({
      take: REPORT_ROW_CAP,
      where: {
        date: { gte: from, lt: to },
        employeeId: q.employeeId ? q.employeeId : { in: ids },
        ...(q.branchId ? { branchId: q.branchId } : {}),
      },
      orderBy: [{ date: 'desc' }, { employeeId: 'asc' }],
      include: { employee: { select: { name: true } } },
    });
  }

  /** Nightly job: stores the finished day for every owner. Idempotent (upsert per date and employee). */
  async storeDaily(isoDate: string): Promise<number> {
    const { from, to } = dayRange(isoDate);
    const rows = await this.compute({}, from, to);
    for (const r of rows) {
      const data = {
        branchId: r.branchId,
        received: r.received,
        replied: r.replied,
        repliedWithinSla: r.repliedWithinSla,
        unanswered: r.unanswered,
        overdue: r.overdue,
        medianFirstReplyMin: r.medianFirstReplyMin,
        pausedMin: r.pausedMin,
      };
      await this.prisma.emailScorecardDaily.upsert({
        where: {
          date_employeeId: { date: new Date(`${isoDate}T00:00:00Z`), employeeId: r.employeeId },
        },
        create: { date: new Date(`${isoDate}T00:00:00Z`), employeeId: r.employeeId, ...data },
        update: data,
      });
    }
    return rows.length;
  }

  // ------------------------------------------------------------------ digest

  async digest(user: AuthUser, isoDate = todayIst()) {
    const { from, to } = dayRange(isoDate);
    const open = await this.access.threadWhere(user, {
      status: { in: [...OPEN] },
      noReplyNeeded: false,
      deletedAtSource: null,
      // owners see their own queue; managers see their scope
      ...(user.scope.scope === 'OWN' ? { assignedToId: user.employeeId ?? '' } : {}),
    });
    const [overdue, dueToday, urgent, unanswered, items] = await Promise.all([
      this.prisma.emailThread.count({ where: { AND: [open, { overdue: true }] } }),
      this.prisma.emailThread.count({
        where: { AND: [open, { overdue: false, slaDueAt: { gte: from, lt: to } }] },
      }),
      this.prisma.emailThread.count({ where: { AND: [open, { urgency: 'HIGH' }] } }),
      this.prisma.emailThread.count({ where: open }),
      this.prisma.emailThread.findMany({
        where: open,
        orderBy: [{ overdue: 'desc' }, { slaDueAt: 'asc' }],
        take: 10,
        select: {
          id: true,
          subject: true,
          senderName: true,
          senderAddr: true,
          overdue: true,
          urgency: true,
          slaDueAt: true,
          assignedTo: { select: { name: true } },
        },
      }),
    ]);
    return { date: isoDate, overdue, dueToday, urgent, unanswered, items };
  }

  private t(key: string, lang: string, args?: Record<string, unknown>): string {
    return this.i18n.translate(key, { lang, args }) as string;
  }

  /** Morning job: one in-app summary per staff user with the inbox permission (and an email when SYSTEM_SMTP_URL is set). */
  async sendDigests(now = new Date()): Promise<number> {
    if (!(await this.settings.get('channel.email.enabled'))) return 0;
    const cfg = await this.settings.get('email.dailySummary');
    const date = todayIst(now);
    const users = await this.prisma.user.findMany({
      where: {
        status: 'ACTIVE',
        type: 'STAFF',
        userRoles: {
          some: { role: { rolePermissions: { some: { permission: { code: 'email.inbox' } } } } },
        },
      },
      select: { id: true, language: true, employee: { select: { email: true } } },
    });
    const smtp = this.config.get('SYSTEM_SMTP_URL', { infer: true });
    const transport = smtp ? createTransport(smtp) : null;
    let sent = 0;
    for (const u of users) {
      try {
        const principal = await this.accessSvc.getJobPrincipal(u.id);
        if (!principal) continue;
        const d = await this.digest(principal, date);
        if (!cfg.sendWhenEmpty && d.unanswered === 0) continue;
        await this.notifications.notify(
          { userIds: [u.id] },
          {
            type: 'summary.daily',
            titleKey: 'notif.email.summary.title',
            bodyKey: 'notif.email.summary.body',
            params: { overdue: d.overdue, dueToday: d.dueToday, urgent: d.urgent },
            deepLink: '/email?overdue=true',
            dedupeKey: `email:digest:${u.id}:${date}`,
          },
        );
        if (transport && u.employee?.email) {
          const lang = u.language === 'HI' ? 'hi' : 'en';
          await transport.sendMail({
            from: this.config.get('SYSTEM_MAIL_FROM', { infer: true }),
            to: u.employee.email,
            subject: this.t('ai.email.fallback_subject', lang),
            text: [
              this.t('ai.email.digest_line', lang, {
                overdue: d.overdue,
                dueToday: d.dueToday,
                urgent: d.urgent,
                unanswered: d.unanswered,
              }),
              '',
              ...d.items.map((i) => `- ${i.subject} (${i.senderName ?? i.senderAddr ?? ''})`),
            ].join('\n'),
          });
        }
        sent++;
      } catch (e) {
        this.logger.warn(`digest for ${u.id}: ${String(e)}`);
      }
    }
    return sent;
  }
}
