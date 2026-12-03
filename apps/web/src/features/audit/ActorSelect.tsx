import { useQuery } from '@tanstack/react-query';
import { Select, Spin } from 'antd';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/axios';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';

interface Actor {
  id: string;
  name: string;
  type: 'STAFF' | 'VENDOR';
}

interface Props {
  value?: string;
  onChange?: (v: string | undefined) => void;
  onBlur?: () => void;
  id?: string;
  invalid?: boolean;
}

/** "Done by" filter: search people by name, mobile or email instead of typing a user ID. */
export function ActorSelect({ value, onChange, onBlur, id, invalid }: Props) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<Actor | null>(null);
  const q = useDebouncedValue(text.trim(), 300);
  const res = useQuery({
    queryKey: ['audit', 'actors', q],
    enabled: q.length >= 2,
    staleTime: 60_000,
    meta: { silent: true },
    queryFn: async () =>
      (await api.get<{ data: Actor[] }>('/audit/actors', { params: { q } })).data.data,
  });
  const options = useMemo(() => {
    const map = new Map<string, string>();
    if (picked && value === picked.id) map.set(picked.id, picked.name);
    (res.data ?? []).forEach((a) => map.set(a.id, a.name));
    return [...map].map(([v, label]) => ({ value: v, label }));
  }, [res.data, picked, value]);
  return (
    <Select
      id={id}
      showSearch
      allowClear
      value={value || undefined}
      onChange={(v) => {
        const hit = res.data?.find((a) => a.id === v);
        if (hit) setPicked(hit);
        onChange?.(v as string | undefined);
      }}
      onBlur={onBlur}
      onSearch={setText}
      filterOption={false}
      options={options}
      status={invalid ? 'error' : undefined}
      loading={res.isFetching}
      placeholder={t('audit.filter.actor_placeholder')}
      notFoundContent={
        res.isFetching ? (
          <Spin size="small" />
        ) : q.length < 2 ? (
          t('audit.filter.actor_hint')
        ) : (
          t('state.empty.no_results')
        )
      }
      style={{ width: '100%' }}
    />
  );
}
