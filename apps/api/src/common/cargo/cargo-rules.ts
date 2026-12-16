import type { RawFieldError } from '../exceptions/app.exception';

export type CargoClassValue = 'STANDARD' | 'ODC' | 'OVERWEIGHT';

/** Largest cargo dimension accepted, in feet (one decimal place). */
export const MAX_CARGO_DIM_FT = 99.9;
/** Largest cargo weight accepted, in tonnes (matches the enquiry line weight limit). */
export const MAX_CARGO_WEIGHT_T = 999;

export interface CargoInput {
  cargoClass?: CargoClassValue | string | null;
  cargoLengthFt?: number | null;
  cargoWidthFt?: number | null;
  cargoHeightFt?: number | null;
  /** Cargo weight in tonnes (`weightT` on an enquiry line, `cargoWeightT` on a placement). */
  weightT?: number | null;
}

const num = (v: unknown): number | undefined => {
  if (v === null || v === undefined || v === '') return undefined;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : Number.NaN;
};

function check(
  errs: RawFieldError[],
  field: string,
  value: unknown,
  max: number,
  required: boolean,
): void {
  const n = num(value);
  if (n === undefined) {
    if (required) errs.push({ field, code: 'REQUIRED' });
    return;
  }
  if (Number.isNaN(n) || n <= 0 || n > max) {
    errs.push({ field, code: 'OUT_OF_RANGE', params: { min: 0.1, max } });
  }
}

/**
 * Cargo class rules. ODC needs length, width, height (> 0, at most 99.9 ft) and weight (> 0).
 * OVERWEIGHT needs the weight. STANDARD ignores the dimensions. Pure: returns field errors
 * (empty = valid). `prefix` is prepended to the field names, e.g. `lines.0.`; `weightField`
 * names the weight field of the record being checked.
 */
export function validateCargo(
  c: CargoInput,
  prefix = '',
  weightField = 'weightT',
): RawFieldError[] {
  const errs: RawFieldError[] = [];
  const cls = c.cargoClass ?? 'STANDARD';
  if (cls === 'ODC') {
    check(errs, `${prefix}cargoLengthFt`, c.cargoLengthFt, MAX_CARGO_DIM_FT, true);
    check(errs, `${prefix}cargoWidthFt`, c.cargoWidthFt, MAX_CARGO_DIM_FT, true);
    check(errs, `${prefix}cargoHeightFt`, c.cargoHeightFt, MAX_CARGO_DIM_FT, true);
    check(errs, `${prefix}${weightField}`, c.weightT, MAX_CARGO_WEIGHT_T, true);
  } else if (cls === 'OVERWEIGHT') {
    check(errs, `${prefix}${weightField}`, c.weightT, MAX_CARGO_WEIGHT_T, true);
  }
  return errs;
}

/** Dimensions to store: kept for ODC, cleared otherwise (a class change never leaves stale sizes behind). */
export function cargoDimensionsFor(
  cls: CargoClassValue | string | null | undefined,
  c: Pick<CargoInput, 'cargoLengthFt' | 'cargoWidthFt' | 'cargoHeightFt'>,
): { cargoLengthFt: number | null; cargoWidthFt: number | null; cargoHeightFt: number | null } {
  if (cls !== 'ODC') return { cargoLengthFt: null, cargoWidthFt: null, cargoHeightFt: null };
  return {
    cargoLengthFt: num(c.cargoLengthFt) ?? null,
    cargoWidthFt: num(c.cargoWidthFt) ?? null,
    cargoHeightFt: num(c.cargoHeightFt) ?? null,
  };
}
