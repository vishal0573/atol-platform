import type { Enquiry } from './api';
import { cargoFromRecord } from './cargo';
import type { EnquiryFormValues } from './schemas';

export function toFormValues(e: Enquiry, canClientRate: boolean): EnquiryFormValues {
  return {
    type: e.type,
    priority: e.priority,
    duration: e.duration,
    clientId: e.clientId,
    clientContactId: e.clientContact?.id,
    lines: e.enquiryLines.map((l) => ({
      route: {
        originId: l.route.origin.id,
        destinationId: l.route.destination.id,
        routeId: l.routeId,
      },
      vehicleTypeId: l.vehicleTypeId,
      qty: l.qty,
      loadingAt: l.loadingAt ?? undefined,
      material: l.material ?? '',
      weightT: l.weightT == null ? null : Number(l.weightT),
      ...cargoFromRecord(l),
      targetRupees: canClientRate && l.targetRatePaise ? l.targetRatePaise / 100 : null,
    })),
    contract:
      e.type === 'CONTRACT'
        ? {
            months: e.contractMonths,
            monthlyQty: e.contractMonthlyQty,
            startOn: e.contractStartOn?.slice(0, 10),
          }
        : undefined,
    quoteDeadlineAt: e.quoteDeadlineAt ?? undefined,
    remarks: e.remarks ?? '',
    internalRemarks: e.internalRemarks ?? '',
  };
}
