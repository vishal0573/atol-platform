import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';

/** `ENQ-2026-000123` (placements `PLC-`): sequential per year and prefix, never reused (M03 section 4). Runs inside the caller's transaction. */
@Injectable()
export class NumberingService {
  constructor(private readonly prisma: PrismaService) {}

  async next(
    prefix: 'ENQ' | 'PLC',
    tx: Prisma.TransactionClient | PrismaService = this.prisma,
    now: Date = new Date(),
  ): Promise<string> {
    const year = now.getFullYear();
    const key = `${prefix}-${year}`;
    const rows = await tx.$queryRaw<{ value: number }[]>`
      INSERT INTO number_counters (key, value, updated_at) VALUES (${key}, 1, now())
      ON CONFLICT (key) DO UPDATE SET value = number_counters.value + 1, updated_at = now()
      RETURNING value`;
    return `${prefix}-${year}-${String(rows[0]?.value ?? 1).padStart(6, '0')}`;
  }
}
