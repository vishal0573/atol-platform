import { DATA_SCOPES, DataScope } from '@atol/shared';

/** Widest of the given scopes (DATA_SCOPES is ordered widest first). */
export function widestScope(scopes: readonly DataScope[]): DataScope {
  let best = DATA_SCOPES.length - 1;
  for (const s of scopes) best = Math.min(best, DATA_SCOPES.indexOf(s));
  return DATA_SCOPES[Math.max(best, 0)] as DataScope;
}
