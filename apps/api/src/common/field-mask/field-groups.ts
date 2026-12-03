import 'reflect-metadata';
import type { AuthUser } from '../auth-user';

/** Confidential field groups (doc 06 section 3.3). Codes match `field_groups.code`. */
export const FIELD_GROUP_CODES = [
  'client_rate',
  'margin',
  'outstanding',
  'other_branch_perf',
] as const;
export type FieldGroupCode = (typeof FIELD_GROUP_CODES)[number];

/**
 * Groups the mask walker knows. `vendor_rate` (vendor buy rates) is derived from permissions, not stored in
 * `field_groups`: see `effectiveFieldGroups`.
 */
export type MaskGroup = FieldGroupCode | 'vendor_rate';

/** Vendor (buy) rates follow `rates.view` / allocation duty (doc 03 section 5); never shown to staff without either. */
export const canSeeVendorRate = (user: AuthUser): boolean =>
  user.type === 'VENDOR' ||
  user.permissions.has('placements.allocate') ||
  user.permissions.has('rates.view');

/** The groups the mask walker may keep for this caller: stored field groups plus the derived `vendor_rate`. */
export function effectiveFieldGroups(user: AuthUser): ReadonlySet<string> {
  return canSeeVendorRate(user) ? new Set([...user.fieldGroups, 'vendor_rate']) : user.fieldGroups;
}

const METADATA_KEY = 'atol:confidential-fields';

/**
 * Tags a response DTO property as confidential. It is removed from every response (and export built with
 * `maskConfidential`) unless the caller's roles include the group.
 *
 *   class EnquiryDto { @Confidential('client_rate') clientRatePaise!: number }
 */
export function Confidential(group: FieldGroupCode): PropertyDecorator {
  return (target, property) => {
    const ctor = target.constructor;
    const own =
      (Reflect.getOwnMetadata(METADATA_KEY, ctor) as Map<string, FieldGroupCode> | undefined) ??
      new Map();
    const inherited = Reflect.getMetadata(METADATA_KEY, ctor) as
      Map<string, FieldGroupCode> | undefined;
    for (const [k, v] of inherited ?? []) if (!own.has(k)) own.set(k, v);
    own.set(String(property), group);
    Reflect.defineMetadata(METADATA_KEY, own, ctor);
  };
}

export function confidentialPropsOf(
  instance: object,
): ReadonlyMap<string, FieldGroupCode> | undefined {
  return Reflect.getMetadata(METADATA_KEY, instance.constructor) as
    Map<string, FieldGroupCode> | undefined;
}

/**
 * Safety net for plain objects (Prisma rows, hand-built maps, JSON blobs) that carry no decorator: any property whose
 * name is one of these is confidential regardless of where it appears. Names are exact, so unrelated keys survive.
 */
export const CONFIDENTIAL_KEYS: Record<Exclude<MaskGroup, 'other_branch_perf'>, RegExp> = {
  // vendor buy rate of an allocation line (audit rows, timelines); vendors see their own, staff need rates.view / allocate
  vendor_rate: /^(ratePaise|agreedRatePaise)$/,
  client_rate: /^(clientRate|clientRatePaise|targetRate|targetRatePaise|sellRate|sellRatePaise)$/,
  margin: /^(margin|marginPaise|marginPct|marginPercent|marginPercentage)$/,
  outstanding: /^(outstanding|outstandingPaise|outstandingAmount|outstandingAmountPaise)$/,
};

export function groupOfKey(key: string): MaskGroup | undefined {
  for (const [group, pattern] of Object.entries(CONFIDENTIAL_KEYS)) {
    if (pattern.test(key)) return group as MaskGroup;
  }
  return undefined;
}
