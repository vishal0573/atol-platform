import { PIN_PATTERN, cleanText } from '../../../common/validation/indian-formats';
import { ParsedRow, RowIssue } from '../import.types';

/** Collects issues for one row while it is being validated. */
export class RowCheck<T> {
  readonly issues: RowIssue[] = [];
  readonly warnings: RowIssue[] = [];

  constructor(
    readonly rowNo: number,
    readonly raw: Record<string, string>,
  ) {}

  get(key: string): string {
    return cleanText(this.raw[key] ?? '');
  }

  fail(column: string | undefined, code: string, params?: Record<string, unknown>): void {
    this.issues.push({ column, code, params });
  }

  warn(column: string | undefined, code: string, params?: Record<string, unknown>): void {
    this.warnings.push({ column, code, params });
  }

  required(key: string, max?: number): string {
    const v = this.get(key);
    if (!v) this.fail(key, 'REQUIRED');
    else if (max && v.length > max) this.fail(key, 'MAX_LENGTH', { max });
    return v;
  }

  optional(key: string, max?: number): string | undefined {
    const v = this.get(key);
    if (!v) return undefined;
    if (max && v.length > max) this.fail(key, 'MAX_LENGTH', { max });
    return v;
  }

  pin(key: string): string | undefined {
    const v = this.get(key).replace(/\s/g, '');
    if (!v) return undefined;
    if (!PIN_PATTERN.test(v)) this.fail(key, 'INVALID_PIN');
    return v;
  }

  number(key: string, min: number, max: number): number | undefined {
    const v = this.get(key).replace(/,/g, '');
    if (!v) return undefined;
    const n = Number(v);
    if (!Number.isFinite(n)) {
      this.fail(key, 'INVALID_NUMBER');
      return undefined;
    }
    if (n < min || n > max) this.fail(key, 'OUT_OF_RANGE', { min, max });
    return n;
  }

  oneOf<V extends string>(key: string, values: readonly V[], required = true): V | undefined {
    const v = this.get(key)
      .toUpperCase()
      .replace(/[\s-]+/g, '_');
    if (!v) {
      if (required) this.fail(key, 'REQUIRED');
      return undefined;
    }
    const hit = values.find((x) => x === v);
    if (!hit) this.fail(key, 'INVALID_ENUM', { values: values.join(', ') });
    return hit;
  }

  yesNo(key: string): boolean {
    return ['yes', 'y', 'true', '1', 'हाँ', 'हां'].includes(this.get(key).toLowerCase());
  }

  list(key: string): string[] {
    return this.get(key)
      .split(/[;|,]/)
      .map((s) => cleanText(s))
      .filter(Boolean);
  }

  result(data: T | undefined, duplicateOf?: ParsedRow['duplicateOf']): ParsedRow<T> {
    return {
      rowNo: this.rowNo,
      raw: this.raw,
      issues: this.issues,
      warnings: this.warnings,
      data: this.issues.length ? undefined : data,
      duplicateOf: this.issues.length ? undefined : duplicateOf,
    };
  }
}

/** Reports a value that appears twice in one file: the later occurrence is the error (M15 US-M15-02). */
export function firstSeen(
  seen: Map<string, number>,
  key: string,
  rowNo: number,
): number | undefined {
  const at = seen.get(key);
  if (at === undefined) seen.set(key, rowNo);
  return at;
}

export const newId = (): string => globalThis.crypto.randomUUID();

import type { LocationDirectory } from '../../masters/domain/aliases';

/** Resolves a city typed as name or alias (optionally narrowed by state) to an active location id. */
export function resolveLocation<T>(
  c: RowCheck<T>,
  dir: LocationDirectory,
  nameKey: string,
  stateKey?: string,
): { id: string; name: string } | undefined {
  const text = c.get(nameKey);
  if (!text) return undefined;
  const hits = dir.resolve(text, stateKey ? c.get(stateKey) || undefined : undefined);
  if (!hits.length) {
    c.fail(nameKey, 'LOCATION_NOT_FOUND', { value: text });
    return undefined;
  }
  if (hits.length > 1) {
    c.fail(nameKey, 'LOCATION_AMBIGUOUS', {
      value: text,
      states: hits.map((h) => h.state).join(', '),
    });
    return undefined;
  }
  const hit = hits[0] as (typeof hits)[number];
  if (!hit.isActive) {
    c.fail(nameKey, 'LOCATION_INACTIVE', { value: text });
    return undefined;
  }
  return { id: hit.id, name: hit.name };
}
