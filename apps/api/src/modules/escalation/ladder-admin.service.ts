import { Injectable } from '@nestjs/common';
import type { LadderConfig } from '@atol/shared';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { LADDER_KEY } from '../config/ladder-settings';
import { SettingsService } from '../config/settings.service';
import { OrgTreeService } from '../org/org-tree.service';
import { ACTIVE_TASK } from '../tasks/domain/task.machine';

/**
 * Admin side of the escalation ladder (M16 US-M16-05). Reads and writes go through `SettingsService`, so the value is
 * validated by the registry schema (same rules as the web editor), the version is raised there, the change is audited
 * with before / after and the settings cache is refreshed.
 */
@Injectable()
export class LadderAdminService {
  constructor(
    private readonly settings: SettingsService,
    private readonly prisma: PrismaService,
    private readonly tree: OrgTreeService,
  ) {}

  async get() {
    const cur = await this.settings.resolve(LADDER_KEY);
    const [verticals, levels, inFlight] = await Promise.all([
      this.prisma.vertical.findMany({
        where: { isActive: true },
        select: { code: true, name: true },
        orderBy: { code: 'asc' },
      }),
      this.prisma.level.findMany({
        where: { isActive: true },
        select: { rank: true, name: true },
        orderBy: { rank: 'desc' },
      }),
      this.prisma.task.count({
        where: { status: { in: [...ACTIVE_TASK] } },
      }),
    ]);
    return {
      config: cur.value as LadderConfig,
      source: cur.source,
      default: this.settings.defaultOf(LADDER_KEY),
      verticals,
      levels,
      inFlightTasks: inFlight,
    };
  }

  async save(actor: AuthUser, config: unknown, expectedVersion: number, reason?: string) {
    const cur = (await this.settings.resolve(LADDER_KEY)).value as LadderConfig;
    if (cur.version !== expectedVersion) throw new AppException('VERSION_CONFLICT');
    // `version` is replaced by the server; the client's own value only has to be a number for the schema
    const body = { ...(config as Record<string, unknown>), version: cur.version };
    await this.settings.set(actor, LADDER_KEY, body, { scope: 'GLOBAL' }, reason);
    return this.get();
  }

  /** Who the ladder would reach in one branch: the Branch Manager and the people above, from the reporting lines. */
  chain(branchId: string, user: AuthUser) {
    return this.tree.resolveBranchChain(branchId, user);
  }
}
