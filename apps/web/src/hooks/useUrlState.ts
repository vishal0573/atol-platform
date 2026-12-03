import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Filters kept in the URL (shareable, back-button friendly, and what a drill-down link sets). `set` merges a patch;
 * an empty / undefined value removes the key; any change other than `page` resets `page`.
 */
export function useUrlState() {
  const [sp, setSp] = useSearchParams();
  const values = useMemo(() => Object.fromEntries(sp.entries()), [sp]);
  const set = useCallback(
    (patch: Record<string, string | number | boolean | undefined | null>) => {
      setSp(
        (prev) => {
          const n = new URLSearchParams(prev);
          let resetPage = false;
          for (const [k, v] of Object.entries(patch)) {
            if (v === undefined || v === null || v === '') n.delete(k);
            else n.set(k, String(v));
            if (k !== 'page') resetPage = true;
          }
          if (resetPage && !('page' in patch)) n.delete('page');
          return n;
        },
        { replace: true },
      );
    },
    [setSp],
  );
  const clear = useCallback(
    (keep: string[] = []) => {
      setSp(
        (prev) => {
          const n = new URLSearchParams();
          keep.forEach((k) => prev.get(k) && n.set(k, prev.get(k) as string));
          return n;
        },
        { replace: true },
      );
    },
    [setSp],
  );
  return { values, set, clear, search: sp };
}
