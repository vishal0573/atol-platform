import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  addWorkingMinutes,
  BranchCalendar,
  calendar24x7,
  DayWindow,
  defaultWorkingCalendar,
  DEFAULT_TIMEZONE,
  isWorkingTime,
  nextWorkingStart,
} from './domain/working-hours';
import { assertBranchVisible } from './org-scope';

/**
 * Builds a branch's working calendar (hours per weekday minus the union of company, zone and branch holidays)
 * and exposes the arithmetic to other modules (timers, tasks). A branch without hours uses the company default.
 */
@Injectable()
export class WorkingCalendarService {
  constructor(private readonly prisma: PrismaService) {}

  async forBranch(branchId: string, mode: 'hours' | '24x7' = 'hours'): Promise<BranchCalendar> {
    const branch = await this.prisma.branch.findUnique({
      where: { id: branchId },
      select: {
        zoneId: true,
        timezone: true,
        branchWorkingHours: true,
      },
    });
    if (!branch) throw new AppException('NOT_FOUND');
    const tz = branch.timezone || DEFAULT_TIMEZONE;
    if (mode === '24x7') return calendar24x7(tz);

    const holidays = await this.prisma.holiday.findMany({
      where: {
        isActive: true,
        OR: [{ zoneId: null, branchId: null }, { zoneId: branch.zoneId }, { branchId }],
      },
      select: { date: true },
    });
    const set = new Set(holidays.map((h) => h.date.toISOString().slice(0, 10)));
    if (!branch.branchWorkingHours.length) return defaultWorkingCalendar(set, tz);

    const windows: (DayWindow | null)[] = Array(7).fill(null);
    for (const w of branch.branchWorkingHours) {
      windows[w.weekday] = w.isOff ? null : { open: w.opensAt, close: w.closesAt };
    }
    return { timezone: tz, windows, holidays: set };
  }

  async isWorking(branchId: string, user: AuthUser, at?: string, mode?: 'hours' | '24x7') {
    assertBranchVisible(user, branchId);
    const cal = await this.forBranch(branchId, mode);
    const instant = at ? new Date(at) : new Date();
    return {
      branchId,
      timezone: cal.timezone,
      at: instant.toISOString(),
      isWorkingTime: isWorkingTime(cal, instant),
      nextWorkingStart: nextWorkingStart(cal, instant)?.toISOString() ?? null,
    };
  }

  async addMinutes(
    branchId: string,
    user: AuthUser,
    from: string,
    minutes: number,
    mode?: 'hours' | '24x7',
  ) {
    assertBranchVisible(user, branchId);
    const cal = await this.forBranch(branchId, mode);
    const result = addWorkingMinutes(cal, new Date(from), minutes);
    return {
      branchId,
      timezone: cal.timezone,
      from: new Date(from).toISOString(),
      minutes,
      result: result?.toISOString() ?? null,
      misconfigured: result === null,
    };
  }
}
