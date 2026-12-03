import { Select } from 'antd';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/axios';
import type { Paged } from '@/components/AdminTable';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';

interface Location {
  id: string;
  name: string;
  state: string | null;
  pin: string | null;
}

export interface LocationSelectProps {
  value?: string | null;
  onChange?: (v: string | null, label?: string) => void;
  initial?: { id: string; name: string } | null;
  id?: string;
  status?: boolean;
}

/** Server-side searchable location picker (city master, with alias search handled by the API). */
export function LocationSelect({ value, onChange, initial, id, status }: LocationSelectProps) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search, 350);
  const res = useQuery({
    queryKey: ['org', 'locations', q],
    queryFn: async () =>
      (
        await api.get<Paged<Location>>('/lookups/locations', {
          params: { q: q || undefined, pageSize: 20, isActive: true },
        })
      ).data,
  });
  const options = useMemo(() => {
    const list = (res.data?.data ?? []).map((l) => ({
      value: l.id,
      label: [l.name, l.state].filter(Boolean).join(', '),
    }));
    if (initial && value === initial.id && !list.some((o) => o.value === initial.id)) {
      list.unshift({ value: initial.id, label: initial.name });
    }
    return list;
  }, [res.data, initial, value]);
  return (
    <Select
      id={id}
      showSearch
      allowClear
      status={status ? 'error' : undefined}
      value={value ?? undefined}
      onChange={(v) => onChange?.(v ?? null, options.find((o) => o.value === v)?.label)}
      onSearch={setSearch}
      filterOption={false}
      options={options}
      loading={res.isFetching}
      placeholder={t('org.location.search_placeholder')}
      notFoundContent={res.isError ? t('state.error.generic') : t('state.empty.no_results')}
      style={{ width: '100%' }}
    />
  );
}
