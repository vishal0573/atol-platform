import type { TFunction } from 'i18next';
import { CloseOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { DatePicker, Flex, Input, Select, Segmented, Tag } from 'antd';
import dayjs from 'dayjs';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { ListToolbar } from '@/components/ListToolbar';
import { ENQUIRY_STATUSES, enquiryStatusKey, type EnquiryStatus } from '@/features/enquiries/api';
import { BranchSelect } from '@/features/supply/ui';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { usePermission } from '@/hooks/usePermission';
import { useUrlState } from '@/hooks/useUrlState';
import { pickerDateFormat } from '@/lib/dates';
import {
  REGISTER_NAMES,
  filtersFromUrl,
  isRegisterName,
  useRegister,
  type RegisterName,
  type RegisterRow,
} from './api';
import { Cell } from './columns';
import { ExportButton } from './ExportButton';
import { useEffect } from 'react';

const PLACEMENT_STATUSES = [
  'POSTED',
  'QUOTES_RECEIVED',
  'VENDOR_SELECTED',
  'PARTIALLY_PLACED',
  'FULLY_PLACED',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
];
const QUOTE_STATUSES = [
  'SUBMITTED',
  'WITHDRAWN',
  'DECLINED',
  'SELECTED',
  'NOT_SELECTED',
  'EXPIRED',
];

function statusOptions(name: RegisterName, t: TFunction) {
  if (name === 'quotes')
    return QUOTE_STATUSES.map((s) => ({ value: s, label: t(`status.quote.${s.toLowerCase()}`) }));
  if (name === 'placements' || name === 'failed-placements')
    return PLACEMENT_STATUSES.map((s) => ({
      value: s,
      label: t(`status.placement.${s.toLowerCase()}`),
    }));
  return ENQUIRY_STATUSES.map((s) => ({
    value: s,
    label: t(`status.enquiry.${enquiryStatusKey(s as EnquiryStatus)}`),
  }));
}

/** Filters that come from a drill-down and have no control of their own: shown as removable chips. */
const CHIP_KEYS = [
  'stage',
  'reasonCode',
  'reasonId',
  'source',
  'clientId',
  'ownerId',
  'regionId',
  'zoneId',
  'routeId',
  'vehicleTypeId',
  'vendorId',
  'creatorId',
  'type',
  'excludeTypes',
  'outcome',
  'flagged',
  'overdue',
] as const;

/** W-RPT-02 register viewer: server filters in the URL, columns from `columns[]`, paged, exported with the same filters. */
export default function RegistersPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { name } = useParams<{ name: string }>();
  const url = useUrlState();
  const canExport = usePermission(['reports.export']);
  const valid = isRegisterName(name);
  const reg = (valid ? name : 'enquiries') as RegisterName;
  const filters = filtersFromUrl(url.values);
  const page = Math.max(1, Number(url.values['page'] ?? 1) || 1);
  const query = useRegister(reg, filters, page);

  const [text, setText] = useState(filters['q'] ?? '');
  const debounced = useDebouncedValue(text.trim(), 350);
  useEffect(() => {
    if ((debounced || undefined) !== (filters['q'] || undefined)) url.set({ q: debounced });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const columns = useMemo<AdminColumn<RegisterRow>[]>(
    () =>
      (query.data?.columns ?? []).map((c, i) => ({
        key: c.key,
        title: t(`registers.col.${c.key}`, { defaultValue: c.key }),
        priority: i < 5 ? 1 : i < 9 ? 2 : 3,
        card:
          c.key === 'number' || (i === 0 && !query.data?.columns.some((x) => x.key === 'number'))
            ? 'title'
            : c.key === 'status'
              ? 'badge'
              : undefined,
        align: c.type === 'money' || c.type === 'int' ? 'right' : undefined,
        render: (row: RegisterRow) => <Cell name={reg} col={c.key} type={c.type} row={row} t={t} />,
      })),
    [query.data?.columns, reg, t],
  );

  if (!valid) return <Navigate to="/reports/registers/enquiries" replace />;

  const chips = CHIP_KEYS.filter((k) => filters[k]);
  const statuses = filters['status'] ? filters['status'].split(',') : [];
  const range: [dayjs.Dayjs | null, dayjs.Dayjs | null] = [
    filters['from'] ? dayjs(filters['from']) : null,
    filters['to'] ? dayjs(filters['to']) : null,
  ];
  const filtered = Object.keys(filters).length > 0;

  return (
    <PageContainer title={t('registers.title')} content={t('registers.intro')}>
      <Segmented
        block={false}
        style={{ marginBottom: 12, maxWidth: '100%', overflowX: 'auto' }}
        value={reg}
        aria-label={t('registers.pick')}
        onChange={(v) => {
          const keep = new URLSearchParams();
          for (const k of ['from', 'to', 'branchId'])
            if (url.values[k]) keep.set(k, url.values[k] as string);
          navigate({ pathname: `/reports/registers/${v}`, search: keep.toString() });
        }}
        options={REGISTER_NAMES.map((r) => ({ value: r, label: t(`registers.name.${r}`) }))}
      />
      <ListToolbar
        action={
          canExport ? (
            <ExportButton
              name={reg}
              filters={filters}
              disabled={!query.data || query.data.data.length === 0}
            />
          ) : undefined
        }
      >
        <DatePicker.RangePicker
          allowEmpty={[true, true]}
          format={pickerDateFormat}
          aria-label={t('registers.filter.range')}
          value={range}
          onChange={(r) =>
            url.set({ from: r?.[0]?.format('YYYY-MM-DD'), to: r?.[1]?.format('YYYY-MM-DD') })
          }
        />
        <div style={{ width: 200 }}>
          <BranchSelect
            value={filters['branchId']}
            onChange={(v) => url.set({ branchId: v })}
            placeholder={t('registers.filter.branch')}
            ariaLabel={t('registers.filter.branch')}
          />
        </div>
        <Select
          mode="multiple"
          allowClear
          maxTagCount="responsive"
          style={{ minWidth: 220, maxWidth: '100%' }}
          value={statuses}
          aria-label={t('registers.filter.status')}
          placeholder={t('registers.filter.status')}
          onChange={(v: string[]) => url.set({ status: v.join(',') })}
          options={statusOptions(reg, t)}
        />
        <Input.Search
          allowClear
          style={{ width: 220 }}
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label={t('registers.filter.search')}
          placeholder={t('registers.filter.search')}
        />
      </ListToolbar>
      {chips.length > 0 && (
        <Flex gap={8} wrap style={{ marginBottom: 12 }} data-testid="filter-chips">
          {chips.map((k) => (
            <Tag
              key={k}
              closable
              closeIcon={
                <CloseOutlined
                  aria-label={t('registers.chip.remove', { name: t(`registers.chip.${k}`) })}
                />
              }
              onClose={() => url.set({ [k]: undefined })}
            >
              {t(`registers.chip.${k}`)}: {chipValue(k, filters[k] as string, t)}
            </Tag>
          ))}
        </Flex>
      )}
      <AdminTable<RegisterRow>
        query={query}
        columns={columns}
        rowKey={(r) => String(r['id'] ?? JSON.stringify(r))}
        page={page}
        pageSize={25}
        onPageChange={(p) => url.set({ page: p })}
        empty={{
          filtered,
          title: filtered ? undefined : t('registers.empty'),
          onClearFilters: () => url.clear(),
        }}
        ariaLabel={t(`registers.name.${reg}`)}
      />
    </PageContainer>
  );
}

function chipValue(k: string, v: string, t: TFunction): string {
  if (k === 'stage')
    return t(`dashboards.stage.${v}`, {
      defaultValue: t(`dashboards.pstage.${v}`, { defaultValue: v }),
    });
  if (k === 'source') return t(`dashboards.source.${v}`, { defaultValue: v });
  if (v === 'true') return t('registers.yes');
  return /^[0-9a-f-]{36}$/i.test(v) ? `\u2026${v.slice(-6)}` : v;
}
