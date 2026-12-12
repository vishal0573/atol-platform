import { z } from 'zod';

const STANDARD = /^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{4}$/;
const BH_SERIES = /^[0-9]{2}BH[0-9]{4}[A-Z]{1,2}$/;

/** Vehicle registration as stored: upper case, no spaces or dashes. */
export const normalizeRegNo = (s: string): string => s.replace(/[\s-]+/g, '').toUpperCase();

/** True for standard (MH12AB1234, DL1CAB1234, KA01A1234) and BH series (22BH1234AB) numbers. */
export const isVehicleRegNo = (s: string): boolean => {
  const n = normalizeRegNo(s);
  return STANDARD.test(n) || BH_SERIES.test(n);
};

/** Required vehicle registration number. Message key: val.invalid_reg_no (EN + HI). */
export const vehicleRegNo = z
  .string()
  .trim()
  .min(1, 'val.required')
  .refine(isVehicleRegNo, 'val.invalid_reg_no');
