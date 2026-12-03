import { Select } from 'antd';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';
import type { Paged } from '@/components/AdminTable';
import type { RoleSummary } from '@/features/access/api';
import { usePermission } from '@/hooks/usePermission';

/**
 * Role picker. The role list needs `access.roles`; a user without it can still type role codes (the server checks them),
 * so a scheduler or alert-settings editor is never stuck behind an empty list.
 */
export function RoleSelect({
  value,
  onChange,
  onBlur,
  id,
  invalid,
}: {
  value?: string[];
  onChange?: (v: string[]) => void;
  onBlur?: () => void;
  id?: string;
  invalid?: boolean;
}) {
  const { t } = useTranslation();
  const canList = usePermission(['access.roles']);
  const roles = useQuery({
    queryKey: ['schedules', 'role-options'],
    enabled: canList,
    staleTime: 5 * 60_000,
    meta: { silent: true },
    queryFn: async () =>
      (await api.get<Paged<RoleSummary>>('/roles', { params: { pageSize: 100 } })).data,
  });
  const options = (roles.data?.data ?? [])
    .filter((r) => r.isActive)
    .map((r) => ({ value: r.code, label: `${r.name} (${r.code})` }));
  return (
    <Select
      id={id}
      mode={canList ? 'multiple' : 'tags'}
      value={value ?? []}
      onChange={(v) => onChange?.(v.map((x) => String(x).trim().toUpperCase()))}
      onBlur={onBlur}
      status={invalid ? 'error' : undefined}
      loading={canList && roles.isPending}
      options={canList ? options : []}
      optionFilterProp="label"
      tokenSeparators={[',', ' ']}
      maxTagCount="responsive"
      placeholder={t(canList ? 'schedules.roles_placeholder' : 'schedules.roles_type_codes')}
      aria-label={t('schedules.field.roles')}
      style={{ width: '100%' }}
    />
  );
}
