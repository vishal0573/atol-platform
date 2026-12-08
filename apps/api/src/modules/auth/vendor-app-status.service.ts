import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';

/** `appFlavor` of the partner app (docs/architecture/11). */
export const PARTNER_FLAVOR = 'partner';
/** A signed-in partner refreshes often: write the vendor activity time at most this often. */
const ACTIVITY_BUMP_MS = 3_600_000;

@Injectable()
export class VendorAppStatusService {
  private readonly logger = new Logger(VendorAppStatusService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Keeps `Vendor.appStatus` / `lastActivityAt` true to the partner app (push first, matching, scorecards read them):
   * ACTIVE while a contact of the vendor has a signed-in partner-app device, back to INSTALLED when the last one signs
   * out. Never fails the sign-in: the status is derived and is corrected at the next sign-in or refresh.
   */
  async sync(userId: string, now = new Date()): Promise<void> {
    try {
      const vendor = await this.prisma.vendor.findFirst({
        where: { vendorContacts: { some: { users: { is: { id: userId } } } } },
        select: { id: true, appStatus: true, lastActivityAt: true },
      });
      if (!vendor) return;
      const signedIn = await this.prisma.device.count({
        where: {
          revokedAt: null,
          appFlavor: PARTNER_FLAVOR,
          user: { vendorContact: { is: { vendorId: vendor.id } } },
        },
      });
      if (signedIn > 0) {
        const fresh =
          vendor.lastActivityAt &&
          now.getTime() - vendor.lastActivityAt.getTime() < ACTIVITY_BUMP_MS;
        if (vendor.appStatus === 'ACTIVE' && fresh) return;
        if (vendor.appStatus === 'ACTIVE')
          await this.prisma.vendor.update({
            where: { id: vendor.id },
            data: { lastActivityAt: now },
          });
        else
          await this.prisma.audited.vendor.update({
            where: { id: vendor.id },
            data: { appStatus: 'ACTIVE', lastActivityAt: now },
          });
      } else if (vendor.appStatus === 'ACTIVE') {
        await this.prisma.audited.vendor.update({
          where: { id: vendor.id },
          data: { appStatus: 'INSTALLED' },
        });
      }
    } catch (e) {
      this.logger.warn(`vendor app status not synced for user ${userId}: ${(e as Error).message}`);
    }
  }
}
