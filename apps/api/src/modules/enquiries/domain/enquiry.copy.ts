import type {
  CargoClass,
  EnquiryDuration,
  EnquiryType,
  LoadType,
  Prisma,
  Priority,
} from '@prisma/client';

export interface CopySource {
  type: EnquiryType;
  duration: EnquiryDuration;
  priority: Priority;
  clientId: string;
  clientContactId: string | null;
  branchId: string;
  contractMonths: number | null;
  contractMonthlyQty: number | null;
  remarks: string | null;
  internalRemarks: string | null;
  enquiryLines: Array<{
    lineNo: number;
    routeId: string;
    vehicleTypeId: string;
    qty: number;
    material: string | null;
    weightT: Prisma.Decimal | number | null;
    specialNeeds: string | null;
    stops: Prisma.JsonValue | null;
    targetRatePaise: number | bigint | null;
    loadType?: LoadType;
    cargoClass?: CargoClass;
    cargoLengthFt?: Prisma.Decimal | number | null;
    cargoWidthFt?: Prisma.Decimal | number | null;
    cargoHeightFt?: Prisma.Decimal | number | null;
  }>;
}

/**
 * What a copy carries over (M03 US-09.1: "all fields except dates, status and quotes"). Left out on purpose: number,
 * status and every timestamp (posted, scheduled, quote deadline, loading dates, contract start), quotes, recipients,
 * rate-sent data, the source email link and the attachments (the new request needs its own customer email or RFQ).
 * The target rate is a confidential field and is copied only for a caller who may see it.
 */
export function copyFields(src: CopySource, canSeeTargetRate: boolean) {
  return {
    header: {
      type: src.type,
      duration: src.duration,
      priority: src.priority,
      clientId: src.clientId,
      clientContactId: src.clientContactId,
      branchId: src.branchId,
      contractMonths: src.contractMonths,
      contractMonthlyQty: src.contractMonthlyQty,
      remarks: src.remarks,
      internalRemarks: src.internalRemarks,
    },
    lines: src.enquiryLines.map((l) => ({
      lineNo: l.lineNo,
      routeId: l.routeId,
      vehicleTypeId: l.vehicleTypeId,
      qty: l.qty,
      material: l.material,
      weightT: l.weightT,
      loadType: l.loadType,
      cargoClass: l.cargoClass,
      cargoLengthFt: l.cargoLengthFt,
      cargoWidthFt: l.cargoWidthFt,
      cargoHeightFt: l.cargoHeightFt,
      specialNeeds: l.specialNeeds,
      stops: (l.stops ?? undefined) as Prisma.InputJsonValue | undefined,
      targetRatePaise: canSeeTargetRate ? l.targetRatePaise : null,
    })),
  };
}
