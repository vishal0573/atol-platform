import { Prisma } from '@prisma/client';

/** JSON-safe copy of a Prisma result: BigInt (paise) and Decimal become numbers; Dates stay Dates. */
export function plain<T>(value: T): T {
  const walk = (v: unknown): unknown => {
    if (typeof v === 'bigint') return Number(v);
    if (v === null || typeof v !== 'object') return v;
    if (v instanceof Date) return v;
    if (Prisma.Decimal.isDecimal(v)) return (v as Prisma.Decimal).toNumber();
    if (Array.isArray(v)) return v.map(walk);
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
  };
  return walk(value) as T;
}
