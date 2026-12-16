/**
 * Near-duplicate detection for vehicle types (ATOL-213): "32ft" and "32 ft" and "32 FT." are the same thing.
 * The key is: category + the name lower-cased with unit words unified and every space/punctuation removed.
 */
const UNIT_WORDS: [RegExp, string][] = [
  [/\b(feet|foot|fts)\b/g, 'ft'],
  [/\b(tonnes|tonne|tons|ton|mt)\b/g, 't'],
  [/\b(axles|axel|axels)\b/g, 'axle'],
];

export function normalizeVehicleName(name: string): string {
  let s = name.toLowerCase().normalize('NFKC');
  for (const [re, to] of UNIT_WORDS) s = s.replace(re, to);
  // separate digits from letters first so "32ft" and "32 ft" collapse to the same key
  return s.replace(/[^\p{L}\p{N}]+/gu, '');
}

export interface VehicleTypeShape {
  category: string;
  name: string;
  lengthFt?: number | null;
  body?: string | null;
  axle?: string | null;
  capacityT?: number | null;
  widthFt?: number | null;
  heightFt?: number | null;
}

export function vehicleTypeKey(v: Pick<VehicleTypeShape, 'category' | 'name'>): string {
  return `${v.category}:${normalizeVehicleName(v.name)}`;
}

const norm = (s: string | null | undefined) => (s ? normalizeVehicleName(s) : '');
const num = (n: number | null | undefined) => (n === null || n === undefined ? null : Number(n));

/** All of category, length, body, axle and capacity match (M02-03 AC3): an exact structural duplicate. */
export function sameSpecification(a: VehicleTypeShape, b: VehicleTypeShape): boolean {
  return (
    a.category === b.category &&
    num(a.lengthFt) === num(b.lengthFt) &&
    norm(a.body) === norm(b.body) &&
    norm(a.axle) === norm(b.axle) &&
    num(a.capacityT) === num(b.capacityT) &&
    num(a.widthFt) === num(b.widthFt) &&
    num(a.heightFt) === num(b.heightFt) &&
    // two types with no spec at all only collide by name
    (num(a.lengthFt) !== null || num(a.capacityT) !== null || !!a.body || !!a.axle)
  );
}

/** Finds an existing type that is the same by name key or by full specification. */
export function findNearDuplicate<T extends VehicleTypeShape>(
  candidate: VehicleTypeShape,
  existing: readonly T[],
): { match: T; reason: 'NAME' | 'SPEC' } | undefined {
  const key = vehicleTypeKey(candidate);
  for (const e of existing) {
    if (vehicleTypeKey(e) === key) return { match: e, reason: 'NAME' };
  }
  for (const e of existing) {
    if (sameSpecification(candidate, e)) return { match: e, reason: 'SPEC' };
  }
  return undefined;
}
