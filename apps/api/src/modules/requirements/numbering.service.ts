import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';

/**
 * `ENQ-2026-000123` (placements `PLC-`): sequential per year and prefix, never reused (M03 section 4).
 *
 * The counter is bumped in its own single-statement transaction, never inside the caller's transaction (D-83, ATOL-702):
 * the row lock is then held for one statement instead of the whole post, so concurrent posters no longer queue on
 * `number_counters`. Call it before opening the business transaction. A rolled-back create leaves a gap in the series;
 * a number is still never issued twice.
 */
@Injectable()
export class NumberingService {
  constructor(private readonly prisma: PrismaService) {}

  async next(prefix: 'ENQ' | 'PLC', now: Date = new Date()): Promise<string> {
    const year = now.getFullYear();
    const key = `${prefix}-${year}`;
    const rows = await this.prisma.$queryRaw<{ value: number }[]>`
      INSERT INTO number_counters (key, value, updated_at) VALUES (${key}, 1, now())
      ON CONFLICT (key) DO UPDATE SET value = number_counters.value + 1, updated_at = now()
      RETURNING value`;
    return `${prefix}-${year}-${String(rows[0]?.value ?? 1).padStart(6, '0')}`;
  }
}
