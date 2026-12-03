import { Prisma } from '@prisma/client';
import { confidentialPropsOf, FieldGroupCode, groupOfKey } from './field-groups';

export interface MaskResult<T = unknown> {
  value: T;
  /** Groups whose fields were present and kept because the caller holds the group (drives READ_CONFIDENTIAL audit). */
  read: Set<FieldGroupCode>;
  /** Groups that were stripped. */
  stripped: Set<FieldGroupCode>;
}

const MAX_DEPTH = 32;

function isPassThrough(v: object): boolean {
  return (
    v instanceof Date ||
    Buffer.isBuffer(v) ||
    ArrayBuffer.isView(v) ||
    Prisma.Decimal.isDecimal(v) ||
    typeof (v as { pipe?: unknown }).pipe === 'function' ||
    v.constructor?.name === 'StreamableFile'
  );
}

/**
 * Removes confidential properties the caller may not see (ATOL-208). Walks arrays, plain objects and class instances,
 * dropping (a) properties tagged with `@Confidential(group)` and (b) properties whose name is in CONFIDENTIAL_KEYS,
 * when `allowed` lacks the group. Never mutates the input. Use the same function for exports, socket payloads,
 * push text and AI prompts so every channel applies the same rule.
 */
export function maskConfidential<T>(input: T, allowed: ReadonlySet<string>): MaskResult<T> {
  const read = new Set<FieldGroupCode>();
  const stripped = new Set<FieldGroupCode>();

  const walk = (v: unknown, depth: number): unknown => {
    if (v === null || typeof v !== 'object') return v;
    if (depth > MAX_DEPTH) return undefined; // fail closed on pathological nesting
    if (Array.isArray(v)) return v.map((item) => walk(item, depth + 1));
    if (isPassThrough(v)) return v;

    const tagged = confidentialPropsOf(v);
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(v)) {
      const group = tagged?.get(key) ?? groupOfKey(key);
      if (group) {
        if (!allowed.has(group)) {
          stripped.add(group);
          continue;
        }
        read.add(group);
      }
      out[key] = walk(val, depth + 1);
    }
    return out;
  };

  return { value: walk(input, 0) as T, read, stripped };
}
