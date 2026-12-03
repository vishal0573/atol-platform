import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';

export interface AccessEntry {
  kind: 'TOKEN_VALIDATE' | 'TOKEN_CONSUME' | 'SYNC_PUSH' | 'SYNC_PULL' | 'FILE_DROP' | 'AUTH';
  outcome: 'OK' | 'REJECTED';
  reason?: string;
  ip?: string;
  tokenHint?: string;
  placementId?: string;
  requestId?: string;
}

/** The integration log of M15 US-M15-07/10: every legacy call, accepted or not. Never holds a token, only its last four characters. */
@Injectable()
export class LegacyAccessLogService {
  private readonly logger = new Logger(LegacyAccessLogService.name);

  constructor(private readonly prisma: PrismaService) {}

  async write(e: AccessEntry): Promise<void> {
    try {
      await this.prisma.legacyAccessLog.create({
        data: {
          kind: e.kind,
          outcome: e.outcome,
          reason: e.reason?.slice(0, 40) ?? null,
          ip: e.ip?.slice(0, 45) ?? null,
          tokenHint: e.tokenHint?.slice(0, 8) ?? null,
          placementId: e.placementId ?? null,
          requestId: e.requestId?.slice(0, 40) ?? null,
        },
      });
    } catch (err) {
      // the log must never turn a legacy call into a 500
      this.logger.error(`access log write failed: ${(err as Error).message}`);
    }
  }
}
