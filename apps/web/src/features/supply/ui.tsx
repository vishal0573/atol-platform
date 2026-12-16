import { LockOutlined, WarningOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Button, Rate, Select, Space, Spin, Tag, Tooltip, Typography } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StatusChip } from '@/components/StatusChip';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useOptionLabel } from '@/hooks/useOptions';
import { statusColours } from '@/theme';
import {
  fetchPage,
  routeLabel,
  useBranches,
  useVehicleTypes,
  type AppStatus,
  type FleetStatus,
  type RouteOption,
  type VendorRating,
  type VendorStatus,
  type VendorSummary,
  type VendorType,
} from './api';

/** Stars by how many of the requirements sent were filled, with the counts as text and the rule in a tooltip. */
/** `compact`: stars only, nothing when unrated (list rows); the full text stays in the tooltip. */
export function VendorStars({
  rating,
  compact,
}: {
  rating?: VendorRating | null;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const rule = t('supply.rating.rule');
  if (!rating && compact) return null;
  if (!rating)
    return (
      <Tooltip title={rule}>
        <Typography.Text type="secondary" data-testid="vendor-rating-none">
          {t('supply.rating.none')}
        </Typography.Text>
      </Tooltip>
    );
  const text = t('supply.rating.text', {
    stars: rating.stars,
    supplied: rating.supplied,
    sent: rating.sent,
  });
  return (
    <Tooltip title={compact ? `${text}. ${rule}` : rule}>
      <Space size={6} wrap data-testid="vendor-rating" aria-label={text}>
        <Rate disabled value={rating.stars} style={{ fontSize: compact ? 12 : 14 }} />
        {!compact && <Typography.Text>{text}</Typography.Text>}
      </Space>
    </Tooltip>
  );
}

const lower = <S extends string>(s: S) => s.toLowerCase() as Lowercase<S>;

export function VendorStatusChip({ status }: { status: VendorStatus }) {
  return <StatusChip entity="vendor" status={lower(status)} />;
}
export function AppStatusChip({ status }: { status: AppStatus }) {
  return <StatusChip entity="vendor_app_status" status={lower(status)} />;
}
export function FleetStatusChip({ status }: { status: FleetStatus }) {
  return <StatusChip entity="fleet_vehicle" status={lower(status)} />;
}

export function VendorTypeTag({ type }: { type: VendorType }) {
  const typeLabel = useOptionLabel('VENDOR_TYPE');
  return <Tag style={{ marginInlineEnd: 0 }}>{typeLabel(type)}</Tag>;
}

/** Red banner/tag used wherever a blacklisted vendor, vehicle or broker must stand out (never colour alone). */
export function BlacklistTag({ text }: { text: string }) {
  const c = statusColours.red;
  return (
    <Tag
      icon={<WarningOutlined style={{ color: c.solid }} />}
      style={{ background: c.tint, borderColor: c.solid, color: c.text, marginInlineEnd: 0 }}
    >
      {text}
    </Tag>
  );
}

/** Small lock badge for restricted / masked values. */
export function LockBadge({ label }: { label: string }) {
  const c = statusColours.grey;
  return (
    <Tag
      icon={<LockOutlined style={{ color: c.solid }} />}
      style={{ background: c.tint, borderColor: c.solid, color: c.text, marginInlineEnd: 0 }}
      data-testid="lock-badge"
    >
      {label}
    </Tag>
  );
}

function noResults(loading: boolean, error: boolean, retry: () => void, t: (k: string) => string) {
  if (loading) return <Spin size="small" />;
  if (error)
    return (
      <Space>
        {t('state.error.generic')}
        <Button size="small" type="link" onClick={retry}>
          {t('state.error.retry')}
        </Button>
      </Space>
    );
  return t('state.empty.no_results');
}

interface SelectBase<V> {
  value?: V;
  onChange?: (v: V) => void;
  onBlur?: () => void;
  id?: string;
  invalid?: boolean;
  disabled?: boolean;
  placeholder?: string;
  /** Accessible name when the picker has no visible label (toolbars). */
  ariaLabel?: string;
}

/** Server-side vendor search (GET /vendors?q=). Brokers can be excluded for owner pickers. */
export function VendorSelect({
  value,
  onChange,
  onBlur,
  id,
  invalid,
  disabled,
  placeholder,
  multiple,
  excludeTypes = [],
  excludeIds = [],
  seed = [],
}: SelectBase<string | string[] | undefined> & {
  multiple?: boolean;
  excludeTypes?: VendorType[];
  excludeIds?: string[];
  /** Vendors already known (selected before any search), so their names show. */
  seed?: { id: string; firm: string }[];
}) {
  const { t } = useTranslation();
  const typeLabel = useOptionLabel('VENDOR_TYPE');
  const [text, setText] = useState('');
  const q = useDebouncedValue(text.trim(), 300);
  const res = useQuery({
    queryKey: ['supply', 'vendor-options', q],
    queryFn: () => fetchPage<VendorSummary>('/vendors', { q, pageSize: 20 }),
    staleTime: 30_000,
    meta: { silent: true },
  });
  const options = useMemo(() => {
    const map = new Map<string, string>();
    seed.forEach((s) => map.set(s.id, s.firm));
    (res.data?.data ?? [])
      .filter((v) => !excludeTypes.includes(v.type) && !excludeIds.includes(v.id))
      .forEach((v) => map.set(v.id, `${v.firm} (${typeLabel(v.type)})`));
    return [...map].map(([v, label]) => ({ value: v, label }));
  }, [res.data, seed, excludeTypes, excludeIds, typeLabel]);
  return (
    <Select
      id={id}
      mode={multiple ? 'multiple' : undefined}
      showSearch
      allowClear
      value={value || undefined}
      onChange={(v) => onChange?.(v as string | string[])}
      onBlur={onBlur}
      onSearch={setText}
      filterOption={false}
      status={invalid ? 'error' : undefined}
      disabled={disabled}
      loading={res.isFetching}
      options={options}
      placeholder={placeholder ?? t('supply.select.vendor_placeholder')}
      notFoundContent={noResults(res.isFetching, res.isError, () => void res.refetch(), t)}
      style={{ width: '100%' }}
    />
  );
}

/** Server-side route search (GET /routes?q=): "Mumbai" finds every route that starts or ends there. */
export function RouteSelect({
  value,
  onChange,
  onBlur,
  id,
  invalid,
  disabled,
  placeholder,
  ariaLabel,
  multiple,
  onRoutes,
  seed = [],
  allowClear = true,
}: SelectBase<string | string[] | undefined> & {
  multiple?: boolean;
  /** Receives the route objects of every option shown, so callers can keep return-route data. */
  onRoutes?: (routes: RouteOption[]) => void;
  seed?: { id: string; label: string }[];
  allowClear?: boolean;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const q = useDebouncedValue(text.trim(), 300);
  const res = useQuery({
    queryKey: ['masters', 'route-options', q],
    queryFn: () => fetchPage<RouteOption>('/lookups/routes', { q, isActive: true, pageSize: 30 }),
    staleTime: 60_000,
    meta: { silent: true },
  });
  useEffect(() => {
    if (res.data) onRoutes?.(res.data.data);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [res.data]);
  const options = useMemo(() => {
    const map = new Map<string, string>();
    seed.forEach((s) => map.set(s.id, s.label));
    (res.data?.data ?? []).forEach((r) => map.set(r.id, routeLabel(r)));
    return [...map].map(([v, label]) => ({ value: v, label }));
  }, [res.data, seed]);
  return (
    <Select
      id={id}
      aria-label={ariaLabel}
      mode={multiple ? 'multiple' : undefined}
      showSearch
      allowClear={allowClear}
      value={value || undefined}
      onChange={(v) => onChange?.(v as string | string[])}
      onBlur={onBlur}
      onSearch={setText}
      filterOption={false}
      status={invalid ? 'error' : undefined}
      disabled={disabled}
      loading={res.isFetching}
      options={options}
      placeholder={placeholder ?? t('supply.select.route_placeholder')}
      notFoundContent={noResults(res.isFetching, res.isError, () => void res.refetch(), t)}
      style={{ width: '100%' }}
    />
  );
}

export function VehicleTypeSelect({
  value,
  onChange,
  onBlur,
  id,
  invalid,
  disabled,
  placeholder,
  ariaLabel,
  multiple,
}: SelectBase<string | string[] | undefined> & { multiple?: boolean }) {
  const { t } = useTranslation();
  const res = useVehicleTypes();
  const options = (res.data?.data ?? []).map((v) => ({
    value: v.id,
    label: v.name,
  }));
  return (
    <Select
      id={id}
      aria-label={ariaLabel}
      mode={multiple ? 'multiple' : undefined}
      showSearch
      allowClear
      optionFilterProp="label"
      value={value || undefined}
      onChange={(v) => onChange?.(v as string | string[])}
      onBlur={onBlur}
      status={invalid ? 'error' : undefined}
      disabled={disabled}
      loading={res.isPending}
      options={options}
      maxTagCount="responsive"
      placeholder={placeholder ?? t('supply.select.vehicle_type_placeholder')}
      notFoundContent={noResults(res.isPending, res.isError, () => void res.refetch(), t)}
      style={{ width: '100%' }}
    />
  );
}

export function BranchSelect({
  value,
  onChange,
  onBlur,
  id,
  invalid,
  disabled,
  placeholder,
  ariaLabel,
}: SelectBase<string | undefined>) {
  const { t } = useTranslation();
  const res = useBranches();
  return (
    <Select
      id={id}
      aria-label={ariaLabel}
      showSearch
      allowClear
      optionFilterProp="label"
      value={value || undefined}
      onChange={(v) => onChange?.(v as string)}
      onBlur={onBlur}
      status={invalid ? 'error' : undefined}
      disabled={disabled}
      loading={res.isPending}
      options={(res.data?.data ?? []).map((b) => ({ value: b.id, label: b.name }))}
      placeholder={placeholder ?? t('supply.select.branch_placeholder')}
      notFoundContent={noResults(res.isPending, res.isError, () => void res.refetch(), t)}
      style={{ width: '100%' }}
    />
  );
}

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <Typography.Title level={5} style={{ marginTop: 0 }}>
      {children}
    </Typography.Title>
  );
}
