import { CheckCircleFilled, MinusCircleFilled } from '@ant-design/icons';
import { Button, Select, Tag } from 'antd';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { statusColours } from '@/theme';
import { useEmployees, type EmployeeRef } from './api';

/** Active / inactive pill: icon + colour + text, never colour alone (design 03 s2.1). */
export function ActiveChip({ active }: { active: boolean }) {
  const { t } = useTranslation();
  const c = statusColours[active ? 'green' : 'grey'];
  const Icon = active ? CheckCircleFilled : MinusCircleFilled;
  return (
    <Tag
      icon={
        <span style={{ color: c.solid }}>
          <Icon />
        </span>
      }
      style={{
        background: c.tint,
        borderColor: c.solid,
        color: c.text,
        borderRadius: 999,
        marginInlineEnd: 0,
      }}
    >
      {t(active ? 'org.status.active' : 'org.status.inactive')}
    </Tag>
  );
}

/** Shown where a head / manager post has nobody: "Vacant" (US-M01-01). */
export function VacantTag() {
  const { t } = useTranslation();
  const c = statusColours.amber;
  return (
    <Tag style={{ background: c.tint, borderColor: c.solid, color: c.text, marginInlineEnd: 0 }}>
      {t('org.vacant')}
    </Tag>
  );
}

export interface EmployeeSelectProps {
  value?: string | null;
  onChange?: (v: string | null) => void;
  /** Known person for `value`, so the label shows before any search. */
  initial?: EmployeeRef | null;
  id?: string;
  status?: boolean;
  excludeId?: string;
  placeholder?: string;
  disabled?: boolean;
}

/** Server-side searchable employee picker (active people). */
export function EmployeeSelect({
  value,
  onChange,
  initial,
  id,
  status,
  excludeId,
  placeholder,
  disabled,
}: EmployeeSelectProps) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search, 350);
  const res = useEmployees({ q, pageSize: 20, status: 'ACTIVE' });
  const options = useMemo(() => {
    const list = (res.data?.data ?? [])
      .filter((e) => e.id !== excludeId)
      .map((e) => ({
        value: e.id,
        label: `${e.name} (${e.designation.name}${e.homeBranch ? `, ${e.homeBranch.code}` : ''})`,
      }));
    if (initial && value === initial.id && !list.some((o) => o.value === initial.id)) {
      list.unshift({ value: initial.id, label: initial.name });
    }
    return list;
  }, [res.data, initial, value, excludeId]);

  return (
    <Select
      id={id}
      showSearch
      allowClear
      disabled={disabled}
      status={status ? 'error' : undefined}
      value={value ?? undefined}
      onChange={(v) => onChange?.(v ?? null)}
      onSearch={setSearch}
      filterOption={false}
      options={options}
      loading={res.isFetching}
      placeholder={placeholder ?? t('org.employee.search_placeholder')}
      notFoundContent={res.isError ? t('state.error.generic') : t('state.empty.no_results')}
      style={{ width: '100%' }}
    />
  );
}

/** Simple option helper for id/name lists. */
export const toOptions = <T extends { id: string; name: string; code?: string | null }>(
  rows: T[] | undefined,
  withCode = false,
) =>
  (rows ?? []).map((r) => ({
    value: r.id,
    label: withCode && r.code ? `${r.name} (${r.code})` : r.name,
  }));

export function CancelButton({ onCancel }: { onCancel: () => void }) {
  const { t } = useTranslation();
  return <Button onClick={onCancel}>{t('common.button.cancel')}</Button>;
}
