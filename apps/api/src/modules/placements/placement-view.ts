import type { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { canSeeVendorRate } from '../../common/field-mask/field-groups';
import { plain } from '../requirements/plain';
import { placementOutcome, reconcile } from './domain/placement.derive';
import { PLACEMENT_MACHINE } from './domain/placement.machine';

export const PLACEMENT_INCLUDE = {
  client: { select: { id: true, name: true } },
  branch: { select: { id: true, name: true } },
  owner: { select: { id: true, name: true } },
  route: {
    select: {
      id: true,
      origin: { select: { id: true, name: true } },
      destination: { select: { id: true, name: true } },
    },
  },
  vehicleType: { select: { id: true, name: true, category: true } },
  reason: { select: { id: true, type: true, code: true, label: true, labelHi: true } },
  enquiry: { select: { id: true, number: true, type: true } },
  placementAllocations: {
    orderBy: { lineNo: 'asc' },
    include: { vendor: { select: { id: true, firm: true, type: true } } },
  },
} satisfies Prisma.PlacementInclude;

export type PlacementRow = Prisma.PlacementGetPayload<{ include: typeof PLACEMENT_INCLUDE }>;

export { canSeeVendorRate };

/** Staff view of a placement. `clientRatePaise` is stripped later by the global field mask. */
export function presentPlacement(p: PlacementRow, user: AuthUser) {
  const { placementAllocations, ...rest } = p;
  const qty = reconcile(p.qtyRequired, placementAllocations);
  const showRate = canSeeVendorRate(user);
  return plain({
    ...rest,
    source: p.enquiryId ? 'ENQUIRY' : 'DIRECT',
    quantities: qty,
    outcome: placementOutcome(p.status, qty, p.reason?.type ?? null),
    actions: PLACEMENT_MACHINE.actionsFrom(p.status),
    allocations: placementAllocations.map(({ ratePaise, ...line }) => ({
      ...line,
      detailsReceived: !!line.vehicleRegNo && !!line.driverMobile,
      ...(showRate ? { ratePaise } : {}),
    })),
  });
}
