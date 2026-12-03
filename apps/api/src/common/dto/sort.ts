import { AppException } from '../exceptions/app.exception';

/** Parses `?sort=-createdAt,number` against a whitelist; unknown field = 400 INVALID_SORT. */
export function parseSort(
  sort: string | undefined,
  allowed: readonly string[],
  fallback: Record<string, 'asc' | 'desc'>[] = [],
): Record<string, 'asc' | 'desc'>[] {
  if (!sort) return fallback;
  return sort.split(',').map((part) => {
    const desc = part.startsWith('-');
    const field = desc ? part.slice(1) : part;
    if (!allowed.includes(field))
      throw new AppException('INVALID_SORT', { field, allowed: allowed.join(', ') });
    return { [field]: desc ? 'desc' : 'asc' };
  });
}
