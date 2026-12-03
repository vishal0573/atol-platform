import 'reflect-metadata';

/** Confidential field groups (doc 06 section 3.3). Codes match `field_groups.code`. */
export const FIELD_GROUP_CODES = [
  'client_rate',
  'margin',
  'outstanding',
  'other_branch_perf',
] as const;
export type FieldGroupCode = (typeof FIELD_GROUP_CODES)[number];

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
export const CONFIDENTIAL_KEYS: Record<Exclude<FieldGroupCode, 'other_branch_perf'>, RegExp> = {
  client_rate: /^(clientRate|clientRatePaise|targetRate|targetRatePaise|sellRate|sellRatePaise)$/,
  margin: /^(margin|marginPaise|marginPct|marginPercent|marginPercentage)$/,
  outstanding: /^(outstanding|outstandingPaise|outstandingAmount|outstandingAmountPaise)$/,
};

export function groupOfKey(key: string): FieldGroupCode | undefined {
  for (const [group, pattern] of Object.entries(CONFIDENTIAL_KEYS)) {
    if (pattern.test(key)) return group as FieldGroupCode;
  }
  return undefined;
}
