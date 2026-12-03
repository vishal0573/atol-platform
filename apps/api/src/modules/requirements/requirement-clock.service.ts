import { Injectable } from '@nestjs/common';
import { SettingsService } from '../config/settings.service';
import { BranchCalendar } from '../org/domain/working-hours';
import { WorkingCalendarService } from '../org/working-calendar.service';
import { dueAfter } from './domain/timer-math';

/** Due-date arithmetic for requirement timers: branch calendar + the `respectWorkingHours` flag of each timer. */
@Injectable()
export class RequirementClock {
  constructor(
    private readonly calendars: WorkingCalendarService,
    private readonly settings: SettingsService,
  ) {}

  /** Calendar for a branch, or null for a 24x7 (wall-clock) timer. */
  async calendar(branchId: string, respectWorkingHours: boolean): Promise<BranchCalendar | null> {
    return respectWorkingHours ? this.calendars.forBranch(branchId) : null;
  }

  async due(branchId: string, from: Date, minutes: number, respectWorkingHours: boolean) {
    return dueAfter(await this.calendar(branchId, respectWorkingHours), from, minutes);
  }

  timer(
    kind: 'placement' | 'enquiry' | 'enquiryLarge',
    priority: 'NORMAL' | 'URGENT' | 'CRITICAL',
    branchId: string,
  ) {
    return this.settings.get(`timers.${kind}.${priority}` as const, { branchId });
  }
}
