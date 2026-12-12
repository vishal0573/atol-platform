import { randomUUID } from 'node:crypto';
import { InjectQueue } from '@nestjs/bullmq';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { Queue } from 'bullmq';
import { I18nService } from 'nestjs-i18n';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { Env } from '../../config/env.schema';
import { AnalyticsService } from '../analytics/analytics.service';
import { istDay } from '../analytics/domain/period';
import { AccessService } from '../auth/access.service';
import { SettingsService } from '../config/settings.service';
import { workersEnabled } from '../messaging/messaging.worker';
import { RegistersService } from '../registers/registers.service';
import { ScorecardsService } from '../scorecards/scorecards.service';
import { Cadence, ReportWindow, cadenceOf, cronOf, windowDays } from './domain/cadence';
import type {
  CreateReportScheduleDto,
  ReportRunsQueryDto,
  UpdateReportScheduleDto,
} from './dto/reports.dto';
import { REPORT_KINDS, ReportKind, ReportKindKey } from './report-kinds';
import { REPORT_MAILER, ReportMailer } from './report-mailer';
import { LIST_CAP } from '../../common/dto/query-caps';

export const REPORT_QUEUE = 'analytics-jobs';
export const REPORT_JOB = 'report-run';
export const REPORT_TZ = 'Asia/Kolkata';
const schedulerId = (id: string): string => `report-${id}`;

interface StoredFilters {
  window: ReportWindow;
  branchId?: string;
  zoneId?: string;
  regionId?: string;
}
type Outcome = {
  userId: string;
  status: 'SENT' | 'SKIPPED' | 'FAILED';
  reason?: string;
  attached?: boolean;
};

const cadenceFrom = (d: {
  frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY';
  time: string;
  weekday?: number;
  dayOfMonth?: number;
}): Cadence => {
  if (d.frequency === 'DAILY') return { frequency: 'DAILY', time: d.time };
  if (d.frequency === 'WEEKLY')
    return { frequency: 'WEEKLY', time: d.time, weekday: d.weekday ?? 1 };
  return { frequency: 'MONTHLY', time: d.time, dayOfMonth: d.dayOfMonth ?? 1 };
};

/**
 * Scheduled reports (M20, ATOL-607). A schedule names a report, a cadence in IST, a period and recipient roles. At the
 * scheduled time (BullMQ job scheduler, in the API process) every active staff user holding a recipient role gets the
 * report generated with THEIR OWN permissions and data scope: a recipient without the permission the report needs is
 * skipped, one without export rights gets the summary but no spreadsheet, and confidential fields are masked by the
 * same code paths as the screens. One `report_runs` row per (schedule, slot) makes a repeated or retried job a no-op.
 */
@Injectable()
export class ReportsSchedulerService {
  private readonly logger = new Logger(ReportsSchedulerService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly access: AccessService,
    private readonly settings: SettingsService,
    private readonly registers: RegistersService,
    private readonly analytics: AnalyticsService,
    private readonly scorecards: ScorecardsService,
    private readonly i18n: I18nService,
    private readonly config: ConfigService<Env, true>,
    @Inject(REPORT_MAILER) private readonly mailer: ReportMailer,
    @InjectQueue(REPORT_QUEUE) private readonly queue: Queue,
  ) {}

  private t(key: string, lang: string, args?: Record<string, unknown>): string {
    return this.i18n.translate(key, { lang, args }) as string;
  }

  // ------------------------------------------------------------------ schedule CRUD

  private present(s: {
    id: string;
    name: string;
    report: string;
    cron: string;
    filters: unknown;
    recipients: unknown;
    isActive: boolean;
    lastRunAt: Date | null;
    ownerId: string;
    createdAt: Date;
  }) {
    const f = (s.filters ?? {}) as Partial<StoredFilters>;
    return {
      id: s.id,
      name: s.name,
      report: s.report,
      cadence: cadenceOf(s.cron) ?? null,
      cron: s.cron,
      timezone: REPORT_TZ,
      window: f.window ?? 'yesterday',
      filters: {
        branchId: f.branchId ?? null,
        zoneId: f.zoneId ?? null,
        regionId: f.regionId ?? null,
      },
      roles: ((s.recipients as { roles?: string[] })?.roles ?? []) as string[],
      isActive: s.isActive,
      lastRunAt: s.lastRunAt,
      ownerId: s.ownerId,
      createdAt: s.createdAt,
    };
  }

  private async assertRoles(roles: string[]): Promise<string[]> {
    const uniq = [...new Set(roles.map((r) => r.trim().toUpperCase()))];
    const found = await this.prisma.role.findMany({
      where: { code: { in: uniq } },
      select: { code: true },
    });
    const missing = uniq.filter((c) => !found.some((f) => f.code === c));
    if (missing.length)
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'roles', code: 'INVALID_FORMAT', params: { value: missing.join(', ') } }],
      });
    return uniq;
  }

  /** The viewer may only schedule what they may run themselves. */
  private assertKind(user: AuthUser, report: string): ReportKind {
    const kind = REPORT_KINDS[report as ReportKindKey];
    if (!kind) throw new AppException('NOT_FOUND');
    if (!kind.needs.every((p) => user.permissions.has(p))) throw new AppException('FORBIDDEN');
    return kind;
  }

  private owned(user: AuthUser): Prisma.ReportScheduleWhereInput {
    return user.scope.company
      ? {}
      : { ownerId: user.employeeId ?? '00000000-0000-0000-0000-000000000000' };
  }

  async list(user: AuthUser) {
    const rows = await this.prisma.reportSchedule.findMany({
      take: LIST_CAP,
      where: this.owned(user),
      orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }],
    });
    return { data: rows.map((r) => this.present(r)) };
  }

  private async one(user: AuthUser, id: string) {
    const row = await this.prisma.reportSchedule.findFirst({ where: { id, ...this.owned(user) } });
    if (!row) throw new AppException('NOT_FOUND');
    return row;
  }

  async create(user: AuthUser, dto: CreateReportScheduleDto) {
    if (!user.employeeId) throw new AppException('FORBIDDEN');
    this.assertKind(user, dto.report);
    const roles = await this.assertRoles(dto.roles);
    const filters: StoredFilters = {
      window: dto.window as ReportWindow,
      ...(dto.branchId ? { branchId: dto.branchId } : {}),
      ...(dto.zoneId ? { zoneId: dto.zoneId } : {}),
      ...(dto.regionId ? { regionId: dto.regionId } : {}),
    };
    const row = await this.prisma.reportSchedule.create({
      data: {
        name: dto.name.trim(),
        report: dto.report,
        format: 'xlsx',
        filters: filters as unknown as Prisma.InputJsonValue,
        cron: cronOf(cadenceFrom(dto)),
        channel: 'EMAIL',
        recipients: { roles },
        ownerId: user.employeeId,
        createdBy: user.id,
      },
    });
    await this.audit.record({
      action: 'CREATE',
      entity: 'ReportSchedule',
      entityId: row.id,
      after: this.present(row),
    });
    await this.sync(row.id);
    return this.present(row);
  }

  async update(user: AuthUser, id: string, dto: UpdateReportScheduleDto) {
    const cur = await this.one(user, id);
    const before = this.present(cur);
    const cad = before.cadence;
    const frequency = dto.frequency ?? cad?.frequency ?? 'DAILY';
    const cron = cronOf(
      cadenceFrom({
        frequency,
        time: dto.time ?? cad?.time ?? '08:00',
        weekday: dto.weekday ?? (cad && 'weekday' in cad ? cad.weekday : undefined),
        dayOfMonth: dto.dayOfMonth ?? (cad && 'dayOfMonth' in cad ? cad.dayOfMonth : undefined),
      }),
    );
    const f = (cur.filters ?? {}) as Partial<StoredFilters>;
    const filters: StoredFilters = {
      window: (dto.window as ReportWindow) ?? f.window ?? 'yesterday',
      ...((dto.branchId ?? f.branchId) ? { branchId: dto.branchId ?? f.branchId } : {}),
      ...((dto.zoneId ?? f.zoneId) ? { zoneId: dto.zoneId ?? f.zoneId } : {}),
      ...((dto.regionId ?? f.regionId) ? { regionId: dto.regionId ?? f.regionId } : {}),
    };
    const roles = dto.roles ? await this.assertRoles(dto.roles) : before.roles;
    const row = await this.prisma.reportSchedule.update({
      where: { id },
      data: {
        ...(dto.name ? { name: dto.name.trim() } : {}),
        cron,
        filters: filters as unknown as Prisma.InputJsonValue,
        recipients: { roles },
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });
    await this.audit.record({
      action: 'UPDATE',
      entity: 'ReportSchedule',
      entityId: id,
      before,
      after: this.present(row),
    });
    await this.sync(id);
    return this.present(row);
  }

  async deactivate(user: AuthUser, id: string) {
    const cur = await this.one(user, id);
    const row = await this.prisma.reportSchedule.update({
      where: { id },
      data: { isActive: false },
    });
    await this.audit.record({
      action: 'UPDATE',
      entity: 'ReportSchedule',
      entityId: id,
      before: this.present(cur),
      after: this.present(row),
    });
    await this.sync(id);
    return this.present(row);
  }

  async runs(user: AuthUser, id: string, q: ReportRunsQueryDto) {
    await this.one(user, id);
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.reportRun.findMany({
        where: { scheduleId: id },
        orderBy: { startedAt: 'desc' },
        ...toSkipTake(q),
      }),
      this.prisma.reportRun.count({ where: { scheduleId: id } }),
    ]);
    return toPage(rows, total, q);
  }

  /** "Send now": a manual run with its own slot, so it never collides with the scheduled one. */
  async runNow(user: AuthUser, id: string) {
    await this.one(user, id);
    return this.runSchedule(id, `manual-${randomUUID()}`);
  }

  // ------------------------------------------------------------------ BullMQ schedulers

  /** Registers, replaces or removes the job scheduler of one schedule; a no-op where workers are off (tests). */
  async sync(id: string): Promise<void> {
    if (this.config.get('NODE_ENV', { infer: true }) === 'test' || !workersEnabled(this.config))
      return;
    try {
      const s = await this.prisma.reportSchedule.findUnique({ where: { id } });
      if (!s || !s.isActive) {
        await this.queue.removeJobScheduler(schedulerId(id));
        return;
      }
      await this.queue.upsertJobScheduler(
        schedulerId(id),
        { pattern: s.cron, tz: REPORT_TZ },
        {
          name: REPORT_JOB,
          data: { scheduleId: id },
          opts: {
            attempts: 3,
            backoff: { type: 'exponential', delay: 60_000 },
            removeOnComplete: { count: 50 },
            removeOnFail: { count: 200 },
          },
        },
      );
    } catch (e) {
      this.logger.error(`Could not schedule report ${id}: ${String(e)}`);
    }
  }

  /** On start: every active schedule is (re-)registered, every deactivated one removed. */
  async syncAll(): Promise<void> {
    const all = await this.prisma.reportSchedule.findMany({ select: { id: true } });
    for (const s of all) await this.sync(s.id);
  }

  // ------------------------------------------------------------------ the run

  /** Idempotent per (schedule, slot): a repeated slot returns the first run's result without sending again. */
  async runSchedule(
    id: string,
    slot: string,
    now: Date = new Date(),
  ): Promise<{ runId: string; duplicate: boolean; sent: number; skipped: number; failed: number }> {
    const schedule = await this.prisma.reportSchedule.findUnique({ where: { id } });
    if (!schedule) throw new AppException('NOT_FOUND');
    let runId: string;
    try {
      runId = (
        await this.prisma.reportRun.create({
          data: { scheduleId: id, slot: slot.slice(0, 60) },
          select: { id: true },
        })
      ).id;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const first = await this.prisma.reportRun.findUniqueOrThrow({
          where: { scheduleId_slot: { scheduleId: id, slot: slot.slice(0, 60) } },
        });
        return {
          runId: first.id,
          duplicate: true,
          sent: first.sent,
          skipped: first.skipped,
          failed: first.failed,
        };
      }
      throw e;
    }
    const outcomes: Outcome[] = [];
    try {
      if (!(await this.settings.get('channel.email.enabled'))) {
        outcomes.push({ userId: '-', status: 'SKIPPED', reason: 'EMAIL_DISABLED' });
      } else if (!schedule.isActive) {
        outcomes.push({ userId: '-', status: 'SKIPPED', reason: 'INACTIVE' });
      } else {
        const roles = ((schedule.recipients as { roles?: string[] }).roles ?? []) as string[];
        const users = await this.prisma.user.findMany({
          where: {
            status: 'ACTIVE',
            type: 'STAFF',
            userRoles: { some: { role: { code: { in: roles } } } },
          },
          select: { id: true, employee: { select: { email: true } } },
          orderBy: { id: 'asc' },
        });
        for (const u of users) outcomes.push(await this.deliver(schedule, u, now));
      }
    } catch (e) {
      this.logger.error(`report ${id} run failed: ${String(e)}`);
      outcomes.push({ userId: '-', status: 'FAILED', reason: 'RUN_ERROR' });
    }
    const sent = outcomes.filter((o) => o.status === 'SENT').length;
    const failed = outcomes.filter((o) => o.status === 'FAILED').length;
    const skipped = outcomes.filter((o) => o.status === 'SKIPPED').length;
    await this.prisma.reportRun.update({
      where: { id: runId },
      data: {
        status: failed && !sent ? 'FAILED' : failed ? 'PARTIAL' : 'DONE',
        finishedAt: new Date(),
        recipientsTotal: outcomes.length,
        sent,
        skipped,
        failed,
        detail: outcomes as unknown as Prisma.InputJsonValue,
      },
    });
    await this.prisma.reportSchedule.update({ where: { id }, data: { lastRunAt: new Date() } });
    await this.audit.record({
      action: 'CREATE',
      entity: 'ReportRun',
      entityId: runId,
      after: { runId, slot, sent, skipped, failed },
    });
    return { runId, duplicate: false, sent, skipped, failed };
  }

  private async deliver(
    schedule: { id: string; name: string; report: string; filters: unknown },
    u: { id: string; employee: { email: string | null } | null },
    now: Date,
  ): Promise<Outcome> {
    const email = u.employee?.email;
    if (!email) return { userId: u.id, status: 'SKIPPED', reason: 'NO_EMAIL' };
    if (!this.mailer.enabled) return { userId: u.id, status: 'SKIPPED', reason: 'NO_SMTP' };
    try {
      const principal = await this.access.getJobPrincipal(u.id);
      if (!principal) return { userId: u.id, status: 'SKIPPED', reason: 'INACTIVE_USER' };
      const kind = REPORT_KINDS[schedule.report as ReportKindKey];
      if (!kind || !kind.needs.every((p) => principal.permissions.has(p)))
        return { userId: u.id, status: 'SKIPPED', reason: 'NO_PERMISSION' };
      const f = (schedule.filters ?? {}) as Partial<StoredFilters>;
      const { from, to } = windowDays(f.window ?? 'yesterday', istDay(now));
      const lang = principal.language;
      const period = from === to ? from : `${from} - ${to}`;
      const body = await this.build(kind, principal, { from, to, ...f }, lang);
      const lines = [
        this.t('reportmail.intro', lang, { name: schedule.name, period }),
        this.t(`reportmail.kind.${kind.key}`, lang),
        '',
        ...body.lines,
      ];
      const attachments: { filename: string; content: Buffer }[] = [];
      if (kind.register) {
        if (kind.attachNeeds?.every((p) => principal.permissions.has(p))) {
          const file = await this.registers.export(
            kind.register,
            {
              from,
              to,
              branchId: f.branchId,
              zoneId: f.zoneId,
              regionId: f.regionId,
              format: 'xlsx',
            } as never,
            principal,
          );
          attachments.push({ filename: file.filename, content: file.buffer });
          lines.push('', this.t('reportmail.attached', lang));
        } else lines.push('', this.t('reportmail.noattach', lang));
      }
      lines.push('', this.t('reportmail.footer', lang));
      await this.mailer.send({
        to: email,
        subject: this.t('reportmail.subject', lang, { name: schedule.name, period }),
        text: lines.join('\n'),
        attachments,
      });
      return { userId: u.id, status: 'SENT', attached: attachments.length > 0 };
    } catch (e) {
      this.logger.warn(`report ${schedule.id} to ${u.id}: ${String(e)}`);
      return {
        userId: u.id,
        status: 'FAILED',
        reason: e instanceof AppException ? e.code : 'SEND_ERROR',
      };
    }
  }

  /** The body is built from the same services the screens use, so scope and masking are never re-implemented here. */
  private async build(
    kind: ReportKind,
    user: AuthUser,
    q: { from: string; to: string; branchId?: string; zoneId?: string; regionId?: string },
    lang: string,
  ): Promise<{ lines: string[] }> {
    if (kind.register) {
      const page = await this.registers.list(
        kind.register,
        { ...q, page: 1, pageSize: 1 } as never,
        user,
      );
      return { lines: [this.t('reportmail.rows', lang, { count: page.meta.total })] };
    }
    if (kind.key === 'league.branches') {
      const league = await this.scorecards.league(user, {
        periodType: 'MONTH',
        level: 'branch',
      } as never);
      return {
        lines: league.data.slice(0, 20).map((r) =>
          this.t('reportmail.league_line', lang, {
            rank: r.rank ?? '-',
            name: r.name,
            score: r.score ?? '-',
          }),
        ),
      };
    }
    const res =
      kind.key === 'funnel.enquiries'
        ? await this.analytics.enquiryFunnel(user, { period: 'custom', ...q } as never)
        : await this.analytics.placementFunnel(user, { period: 'custom', ...q } as never);
    const stages = ((res.total as { stages?: { key: string; count: number }[] }).stages ?? []).map(
      (s) => this.t('reportmail.stage', lang, { stage: s.key, count: s.count }),
    );
    return { lines: stages };
  }
}
