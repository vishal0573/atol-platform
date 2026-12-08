import { CheckCircleOutlined, MinusCircleOutlined, WarningOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Alert, Button, Card, Col, Flex, Input, Row, Select, Tag, Typography } from 'antd';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { formatIndianNumber } from '@atol/shared';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { ListToolbar } from '@/components/ListToolbar';
import { QueryState } from '@/components/QueryState';
import { ExportButton } from '@/features/registers/ExportButton';
import { usePermission } from '@/hooks/usePermission';
import { useUrlState } from '@/hooks/useUrlState';
import { formatDate } from '@/lib/dates';
import {
  downloadPhoneOnly,
  useAdoption,
  usePhoneOnly,
  type AdoptionBranch,
  type AdoptionFilters,
  type PhoneOnlyRow,
  type PhoneOnlyState,
} from './api';

const STATES: PhoneOnlyState[] = ['NO_APP', 'INACTIVE_30D'];

export function filtersFromUrl(v: Record<string, string>): AdoptionFilters {
  const state = STATES.includes(v['state'] as PhoneOnlyState)
    ? (v['state'] as PhoneOnlyState)
    : undefined;
  return {
    list: v['list'] === 'phone-only',
    branch: v['branch'] || undefined,
    state,
    q: v['q'] || undefined,
    page: Math.max(1, Number(v['page']) || 1),
  };
}

function Tile({
  id,
  label,
  value,
  hint,
  onOpen,
}: {
  id: string;
  label: string;
  value: string;
  hint?: string;
  onOpen?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Card size="small" data-testid={`adoption-tile-${id}`} style={{ height: '100%' }}>
      <Typography.Text type="secondary" style={{ fontSize: 13 }}>
        {label}
      </Typography.Text>
      <div style={{ fontSize: 32, lineHeight: '40px', fontWeight: 700 }}>{value}</div>
      {hint && <Typography.Text type="secondary">{hint}</Typography.Text>}
      {onOpen && (
        <div>
          <Button type="link" size="small" style={{ padding: 0 }} onClick={onOpen}>
            {t('adoption.show_list')}
          </Button>
        </div>
      )}
    </Card>
  );
}

/** App adoption (US-M13-13): brokers with the app, active in 30 days and phone-only by branch; the phone-only list can be exported. */
export default function AdoptionPage() {
  const { t } = useTranslation();
  const url = useUrlState();
  const filters = useMemo(() => filtersFromUrl(url.values), [url.values]);
  const canExport = usePermission(['reports.export']);
  const query = useAdoption();
  const list = usePhoneOnly(filters);
  const nf = formatIndianNumber;
  const openList = (branch?: string) => url.set({ list: 'phone-only', branch, state: undefined });

  const branchCols: AdminColumn<AdoptionBranch>[] = [
    {
      key: 'name',
      title: t('adoption.col.branch'),
      card: 'title',
      render: (r) => r.name ?? t('adoption.no_branch'),
    },
    {
      key: 'brokers',
      title: t('adoption.col.brokers'),
      align: 'right',
      render: (r) => nf(r.brokers),
    },
    { key: 'app', title: t('adoption.col.with_app'), align: 'right', render: (r) => nf(r.withApp) },
    {
      key: 'active',
      title: t('adoption.col.active30'),
      align: 'right',
      render: (r) => nf(r.active30),
    },
    {
      key: 'phone',
      title: t('adoption.col.phone_only'),
      align: 'right',
      render: (r) =>
        r.phoneOnly === 0 ? (
          nf(0)
        ) : (
          <Button
            type="link"
            size="small"
            style={{ padding: 0 }}
            onClick={() => openList(r.branchId ?? 'none')}
            aria-label={t('adoption.open_list', { value: nf(r.phoneOnly) })}
          >
            {nf(r.phoneOnly)}
          </Button>
        ),
    },
  ];

  const rowCols: AdminColumn<PhoneOnlyRow>[] = [
    {
      key: 'firm',
      title: t('adoption.col.firm'),
      card: 'title',
      render: (r) => (r.code ? `${r.firm} (${r.code})` : r.firm),
    },
    {
      key: 'branch',
      title: t('adoption.col.branch'),
      priority: 2,
      render: (r) => r.branch?.name ?? t('adoption.no_branch'),
    },
    {
      key: 'state',
      title: t('adoption.col.state'),
      card: 'badge',
      render: (r) =>
        r.state === 'NO_APP' ? (
          <Tag icon={<MinusCircleOutlined />}>{t('adoption.state.NO_APP')}</Tag>
        ) : (
          <Tag icon={<WarningOutlined />} color="warning">
            {t('adoption.state.INACTIVE_30D')}
          </Tag>
        ),
    },
    {
      key: 'last',
      title: t('adoption.col.last_active'),
      priority: 2,
      render: (r) => (r.lastAppActiveAt ? formatDate(r.lastAppActiveAt) : t('common.dash')),
    },
    {
      key: 'pq',
      title: t('adoption.col.phone_quotes'),
      align: 'right',
      priority: 2,
      render: (r) => nf(r.phoneQuotes),
    },
    {
      key: 'lq',
      title: t('adoption.col.last_quote'),
      priority: 3,
      render: (r) => (r.lastPhoneQuoteAt ? formatDate(r.lastPhoneQuoteAt) : t('common.dash')),
    },
    {
      key: 'contact',
      title: t('adoption.col.contact'),
      priority: 3,
      render: (r) => r.contactName ?? t('common.dash'),
    },
    {
      key: 'phone',
      title: t('adoption.col.phone'),
      render: (r) => r.phone ?? t('common.dash'),
    },
  ];

  return (
    <PageContainer title={t('adoption.title')} content={t('adoption.intro')}>
      <QueryState
        query={query}
        isEmpty={(r) => r.totals.brokers === 0}
        empty={{
          title: t('adoption.empty.title'),
          action: <Typography.Text type="secondary">{t('adoption.empty.body')}</Typography.Text>,
        }}
        skeleton={{ variant: 'dashboard' }}
      >
        {(r) => (
          <Flex vertical gap={16}>
            <Row gutter={[16, 16]}>
              <Col xs={12} md={6}>
                <Tile id="brokers" label={t('adoption.kpi.brokers')} value={nf(r.totals.brokers)} />
              </Col>
              <Col xs={12} md={6}>
                <Tile
                  id="with-app"
                  label={t('adoption.kpi.with_app')}
                  value={nf(r.totals.withApp)}
                  hint={t('adoption.kpi.with_app_hint')}
                />
              </Col>
              <Col xs={12} md={6}>
                <Tile
                  id="active"
                  label={t('adoption.kpi.active30', { days: r.activeDays })}
                  value={nf(r.totals.active30)}
                  hint={t('adoption.kpi.active_hint')}
                />
              </Col>
              <Col xs={12} md={6}>
                <Tile
                  id="phone-only"
                  label={t('adoption.kpi.phone_only')}
                  value={nf(r.totals.phoneOnly)}
                  hint={t('adoption.kpi.phone_hint', {
                    none: nf(r.totals.noApp),
                    quiet: nf(r.totals.inactive30),
                  })}
                  onOpen={r.totals.phoneOnly ? () => openList() : undefined}
                />
              </Col>
            </Row>

            <Typography.Title level={5} style={{ margin: 0 }}>
              {t('adoption.table.branch')}
            </Typography.Title>
            <AdminTable
              query={{ ...query, data: { data: r.byBranch } }}
              columns={branchCols}
              rowKey={(b) => b.branchId ?? 'none'}
              pageSize={100}
              ariaLabel={t('adoption.table.branch')}
            />

            {filters.list && (
              <Card
                size="small"
                data-testid="adoption-list"
                title={t('adoption.list.title')}
                extra={
                  <Button
                    onClick={() =>
                      url.set({
                        list: undefined,
                        branch: undefined,
                        state: undefined,
                        q: undefined,
                      })
                    }
                  >
                    {t('adoption.list.close')}
                  </Button>
                }
              >
                <ListToolbar
                  action={
                    canExport ? (
                      <ExportButton
                        formats={['xlsx']}
                        run={(_f, onProgress) => downloadPhoneOnly(filters, onProgress)}
                        disabled={list.isPending || list.isError}
                      />
                    ) : undefined
                  }
                >
                  <Select
                    allowClear
                    style={{ width: 240 }}
                    aria-label={t('adoption.filter.state')}
                    placeholder={t('adoption.filter.all_states')}
                    value={filters.state}
                    options={STATES.map((s) => ({ value: s, label: t(`adoption.state.${s}`) }))}
                    onChange={(v) => url.set({ state: v })}
                  />
                  <Input.Search
                    allowClear
                    style={{ width: 240 }}
                    aria-label={t('adoption.filter.search')}
                    placeholder={t('adoption.filter.search')}
                    defaultValue={filters.q}
                    onSearch={(v) => url.set({ q: v.trim() || undefined })}
                  />
                </ListToolbar>
                {filters.branch && (
                  <Typography.Paragraph type="secondary">
                    {t('adoption.col.branch')}:{' '}
                    {filters.branch === 'none'
                      ? t('adoption.no_branch')
                      : (r.byBranch.find((b) => b.branchId === filters.branch)?.name ?? '')}{' '}
                    <Button type="link" size="small" onClick={() => url.set({ branch: undefined })}>
                      {t('adoption.list.all_branches')}
                    </Button>
                  </Typography.Paragraph>
                )}
                {list.data?.data.some((x) => x.phoneMasked) && (
                  <Alert
                    type="info"
                    showIcon
                    icon={<CheckCircleOutlined />}
                    style={{ marginBottom: 12 }}
                    message={t('adoption.list.masked')}
                  />
                )}
                <AdminTable
                  query={list}
                  columns={rowCols}
                  rowKey={(x) => x.vendorId}
                  page={filters.page}
                  pageSize={25}
                  onPageChange={(p) => url.set({ page: p })}
                  empty={{ title: t('adoption.list.empty') }}
                  ariaLabel={t('adoption.list.title')}
                />
              </Card>
            )}
            <Typography.Text type="secondary">{t('adoption.definition')}</Typography.Text>
          </Flex>
        )}
      </QueryState>
    </PageContainer>
  );
}
