import { Alert, Button, Select, Space, Spin, Typography } from 'antd';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';
import { errorMessage } from '@/api/errorHandler';
import i18n from '@/i18n';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { LocationSelect } from '@/features/masters/shared';
import {
  useClientSearch,
  useReasonCodes,
  useResolveRoute,
  useRouteBetween,
  useVehicleTypes,
  type ReasonCode,
} from './api';

interface SelectProps {
  value?: string | null;
  onChange?: (v: string | undefined) => void;
  onBlur?: () => void;
  id?: string;
  invalid?: boolean;
  disabled?: boolean;
}

/** Client picker: server-side search by name or code. `seed` shows the saved client before any search. */
export function ClientSelect({
  value,
  onChange,
  onBlur,
  id,
  invalid,
  disabled,
  seed,
}: SelectProps & { seed?: { id: string; name: string } | null }) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const q = useDebouncedValue(text.trim(), 300);
  const res = useClientSearch(q);
  const options = useMemo(() => {
    const map = new Map<string, string>();
    if (seed) map.set(seed.id, seed.name);
    (res.data?.data ?? []).forEach((c) => map.set(c.id, c.code ? `${c.name} (${c.code})` : c.name));
    return [...map].map(([v, label]) => ({ value: v, label }));
  }, [res.data, seed]);
  return (
    <Select
      id={id}
      showSearch
      allowClear
      value={value || undefined}
      onChange={(v) => onChange?.(v as string | undefined)}
      onBlur={onBlur}
      onSearch={setText}
      filterOption={false}
      options={options}
      status={invalid ? 'error' : undefined}
      disabled={disabled}
      loading={res.isFetching}
      placeholder={t('enq.pick.client')}
      notFoundContent={res.isFetching ? <Spin size="small" /> : t('state.empty.no_results')}
      style={{ width: '100%' }}
    />
  );
}

/** Vehicle type picker, grouped by category (container / open / trailer / tanker). */
export function VehicleTypeSelect({ value, onChange, onBlur, id, invalid, disabled }: SelectProps) {
  const { t } = useTranslation();
  const res = useVehicleTypes();
  const options = useMemo(() => {
    const groups = new Map<string, { value: string; label: string }[]>();
    (res.data ?? []).forEach((v) => {
      const list = groups.get(v.category) ?? [];
      list.push({ value: v.id, label: v.name });
      groups.set(v.category, list);
    });
    return [...groups].map(([cat, list]) => ({
      label: t(`enq.category.${cat.toLowerCase()}`, { defaultValue: cat }),
      options: list,
    }));
  }, [res.data, t]);
  return (
    <Select
      id={id}
      showSearch
      optionFilterProp="label"
      allowClear
      value={value || undefined}
      onChange={(v) => onChange?.(v as string | undefined)}
      onBlur={onBlur}
      options={options}
      status={invalid ? 'error' : undefined}
      disabled={disabled}
      loading={res.isPending}
      placeholder={t('enq.pick.vehicle_type')}
      style={{ width: '100%' }}
    />
  );
}

export interface RouteValue {
  originId?: string;
  destinationId?: string;
  /** Resolved from the route master; empty while unresolved or when no route exists. */
  routeId?: string;
}

/**
 * Route by two places (alias search: "Bombay" finds Mumbai). The route id is looked up in the
 * route master; when the pair has no route a message says where to add it.
 */
export function RoutePicker({
  value,
  onChange,
  seed,
  invalid,
  disabled,
}: {
  value?: RouteValue;
  onChange?: (v: RouteValue) => void;
  seed?: { id: string; name: string; state: string }[];
  invalid?: boolean;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const v = value ?? {};
  const route = useRouteBetween(v.originId, v.destinationId);
  const resolve = useResolveRoute();
  const resolved = route.data?.id ?? '';
  const loaded = !route.isFetching && !route.isPending;

  // keep the resolved route id in the form value
  useEffect(() => {
    if (!v.originId || !v.destinationId) return;
    if (route.isFetching) return;
    if ((v.routeId ?? '') !== resolved) onChange?.({ ...v, routeId: resolved });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolved, route.isFetching, v.originId, v.destinationId]);

  const km = route.data?.distanceKm;
  return (
    <Space direction="vertical" size={4} style={{ width: '100%' }}>
      <div className="route-picker">
        <div>
          <Typography.Text type="secondary" id="route-from">
            {t('enq.field.from')}
          </Typography.Text>
          <LocationSelect
            value={v.originId}
            seed={seed}
            exclude={v.destinationId ? [v.destinationId] : []}
            invalid={invalid}
            disabled={disabled}
            onChange={(o) =>
              onChange?.({
                originId: o as string | undefined,
                destinationId: v.destinationId,
                routeId: '',
              })
            }
          />
        </div>
        <div>
          <Typography.Text type="secondary" id="route-to">
            {t('enq.field.to')}
          </Typography.Text>
          <LocationSelect
            value={v.destinationId}
            seed={seed}
            exclude={v.originId ? [v.originId] : []}
            invalid={invalid}
            disabled={disabled}
            onChange={(d) =>
              onChange?.({
                originId: v.originId,
                destinationId: d as string | undefined,
                routeId: '',
              })
            }
          />
        </div>
      </div>
      {v.originId && v.destinationId && route.isFetching && <Spin size="small" />}
      {resolved && (
        <Typography.Text type="secondary">
          {km != null ? t('enq.route.found', { km: Number(km) }) : t('enq.route.found_no_km')}
        </Typography.Text>
      )}
      {v.originId && v.destinationId && loaded && !resolved && !route.isError && (
        <Alert
          type="info"
          showIcon
          message={t('enq.route.none')}
          description={
            <Button
              size="small"
              type="primary"
              loading={resolve.isPending}
              disabled={disabled}
              onClick={() =>
                resolve.mutate(
                  { originId: v.originId!, destinationId: v.destinationId! },
                  {
                    onSuccess: (r) => onChange?.({ ...v, routeId: r.id }),
                    onError: (e) => notify.error(errorMessage(toAppError(e))),
                  },
                )
              }
            >
              {t('enq.route.add')}
            </Button>
          }
        />
      )}
      {route.isError && <Alert type="error" showIcon message={t('state.error.generic')} />}
    </Space>
  );
}

export const reasonLabel = (r: ReasonCode): string =>
  i18n.language === 'hi' && r.labelHi ? r.labelHi : r.label;

/** Reason code picker for one reason type (PAUSE, CANCEL, LOST, CLOSE, FAIL, BACKOUT). */
export function ReasonSelect({
  type,
  value,
  onChange,
  id,
  invalid,
}: {
  type: string | string[];
  value?: string;
  onChange?: (v: string | undefined) => void;
  id?: string;
  invalid?: boolean;
}) {
  const { t } = useTranslation();
  const types = Array.isArray(type) ? type : [type];
  const a = useReasonCodes(types[0] as string);
  const b = useReasonCodes(types[1] ?? '', types.length > 1);
  const options = [...(a.data ?? []), ...(b.data ?? [])].map((r) => ({
    value: r.id,
    label: reasonLabel(r),
  }));
  return (
    <Select
      id={id}
      allowClear
      value={value}
      onChange={(v) => onChange?.(v as string | undefined)}
      options={options}
      status={invalid ? 'error' : undefined}
      loading={a.isPending}
      placeholder={t('enq.pick.reason')}
      style={{ width: '100%' }}
    />
  );
}
