import { useCallback, useState } from 'react';
import { useDebouncedValue } from './useDebouncedValue';

export interface ListState {
  page: number;
  pageSize: number;
  search: string;
  filters: Record<string, string | undefined>;
}

/** Page, search and filters of a register, plus the debounced params to send to the API. */
export function useListParams(initialFilters: Record<string, string | undefined> = {}) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [search, setSearchRaw] = useState('');
  const [filters, setFilters] = useState(initialFilters);
  const q = useDebouncedValue(search.trim(), 350);

  const setSearch = useCallback((v: string) => {
    setSearchRaw(v);
    setPage(1);
  }, []);
  const setFilter = useCallback((key: string, value: string | undefined) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  }, []);
  const clear = useCallback(() => {
    setSearchRaw('');
    setFilters(initialFilters);
    setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isFiltered = search.trim() !== '' || Object.values(filters).some((v) => v !== undefined);
  return {
    page,
    pageSize,
    search,
    filters,
    setSearch,
    setFilter,
    clear,
    isFiltered,
    onPageChange: (p: number, s: number) => {
      setPage(p);
      setPageSize(s);
    },
    params: { page, pageSize, q: q || undefined, ...filters },
  };
}
