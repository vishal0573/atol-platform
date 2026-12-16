import { z } from 'zod';
import { vmsg } from '@/components/Form';

export const LOAD_TYPES = ['FTL', 'PART_LOAD'] as const;
export type LoadType = (typeof LOAD_TYPES)[number];
export const CARGO_CLASSES = ['STANDARD', 'ODC', 'OVERWEIGHT'] as const;
export type CargoClass = (typeof CARGO_CLASSES)[number];

/** Same limits as the server (apps/api/src/common/cargo/cargo-rules.ts). */
export const MAX_CARGO_DIM_FT = 99.9;
export const MAX_CARGO_WEIGHT_T = 999;

const CLASS_RANK: Record<CargoClass, number> = { STANDARD: 0, OVERWEIGHT: 1, ODC: 2 };

/**
 * Can a vehicle type marked `typeClass` take a load of `loadClass`? An ODC type (low-bed, extendable) also takes
 * overweight and standard loads. Unknown values never warn. Used for a warning only: the server does not block.
 */
export function vehicleFitsCargo(
  typeClass: CargoClass | undefined,
  loadClass: CargoClass | undefined,
): boolean {
  if (!typeClass || !loadClass) return true;
  return CLASS_RANK[typeClass] >= CLASS_RANK[loadClass];
}

/** Zod pieces shared by the enquiry line and the placement form. */
export const cargoShape = {
  loadType: z.enum(LOAD_TYPES).optional(),
  cargoClass: z.enum(CARGO_CLASSES).optional(),
  cargoLengthFt: z.number().nullable().optional(),
  cargoWidthFt: z.number().nullable().optional(),
  cargoHeightFt: z.number().nullable().optional(),
};

export interface CargoValues {
  loadType?: LoadType;
  cargoClass?: CargoClass;
  cargoLengthFt?: number | null;
  cargoWidthFt?: number | null;
  cargoHeightFt?: number | null;
}

/** Weight upper limit of the weight input for a class (the normal line limit is 60 t). */
export const weightMaxFor = (cls: CargoClass | undefined, normalMax: number): number =>
  cls && cls !== 'STANDARD' ? MAX_CARGO_WEIGHT_T : normalMax;

function checkNumber(
  v: number | null | undefined,
  max: number,
  messageKey: string,
): string | undefined {
  if (v == null) return 'val.required';
  if (!(v > 0) || v > max) return vmsg(messageKey, { max });
  return undefined;
}

/**
 * Class rules, mirroring the server: ODC needs length, width, height and weight; OVERWEIGHT needs weight;
 * STANDARD ignores the sizes. `add(field, message)` receives the form field key (`weightKey` for the weight).
 */
export function cargoIssues(
  c: CargoValues,
  weight: number | null | undefined,
  weightKey: string,
  add: (field: string, message: string) => void,
): void {
  const cls = c.cargoClass ?? 'STANDARD';
  if (cls === 'STANDARD') return;
  if (cls === 'ODC') {
    (
      [
        ['cargoLengthFt', c.cargoLengthFt],
        ['cargoWidthFt', c.cargoWidthFt],
        ['cargoHeightFt', c.cargoHeightFt],
      ] as const
    ).forEach(([key, val]) => {
      const m = checkNumber(val, MAX_CARGO_DIM_FT, 'enq.cargo.val.dim');
      if (m) add(key, m);
    });
  }
  const m = checkNumber(weight, MAX_CARGO_WEIGHT_T, 'enq.cargo.val.weight');
  if (m) add(weightKey, m);
}

/** API fields of the class: sizes are sent only for ODC. */
export function cargoBody(c: CargoValues) {
  const cls = c.cargoClass ?? 'STANDARD';
  const odc = cls === 'ODC';
  return {
    loadType: c.loadType ?? 'FTL',
    cargoClass: cls,
    cargoLengthFt: odc ? (c.cargoLengthFt ?? undefined) : undefined,
    cargoWidthFt: odc ? (c.cargoWidthFt ?? undefined) : undefined,
    cargoHeightFt: odc ? (c.cargoHeightFt ?? undefined) : undefined,
  };
}

const num = (v: number | string | null | undefined): number | null =>
  v == null || v === '' ? null : Number(v);

/** Form values from an API record (enquiry line or placement). */
export function cargoFromRecord(r: {
  loadType?: LoadType;
  cargoClass?: CargoClass;
  cargoLengthFt?: number | string | null;
  cargoWidthFt?: number | string | null;
  cargoHeightFt?: number | string | null;
}): Required<CargoValues> {
  return {
    loadType: r.loadType ?? 'FTL',
    cargoClass: r.cargoClass ?? 'STANDARD',
    cargoLengthFt: num(r.cargoLengthFt),
    cargoWidthFt: num(r.cargoWidthFt),
    cargoHeightFt: num(r.cargoHeightFt),
  };
}

export interface CargoShown {
  loadType?: LoadType | null;
  cargoClass?: CargoClass | null;
  cargoLengthFt?: number | string | null;
  cargoWidthFt?: number | string | null;
  cargoHeightFt?: number | string | null;
}

/** "20 × 8 × 9 ft" for an ODC record, undefined otherwise. */
export function cargoSizeText(c: CargoShown): string | undefined {
  if (c.cargoClass !== 'ODC') return undefined;
  const parts = [c.cargoLengthFt, c.cargoWidthFt, c.cargoHeightFt].map(num);
  if (parts.some((p) => p === null)) return undefined;
  return `${parts.join(' × ')} ft`;
}
