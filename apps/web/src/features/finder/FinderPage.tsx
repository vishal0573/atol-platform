import { PageContainer } from '@ant-design/pro-components';
import { Alert, Button, Flex, Input, Select, Space, Switch, Tag, Typography } from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { formatIndianNumber } from '@atol/shared';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { EmptyState } from '@/components/EmptyState';
import { ListToolbar } from '@/components/ListToolbar';
import { RateCell } from '@/components/RateCell';
import { routeLabel, type RouteOption } from '@/features/supply/api';
import {
  BlacklistTag,
  RouteSelect,
  VehicleTypeSelect,
  VendorStars,
  VendorTypeTag,
} from '@/features/supply/ui';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useOptions } from '@/hooks/useOptions';
import { usePermission } from '@/hooks/usePermission';
import { useUrlState } from '@/hooks/useUrlState';
import { formatDate } from '@/lib/dates';
import {
  FINDER_MONTHS,
  FINDER_RANKS,
  useVendorFinder,
  type FinderFilters,
  type FinderRank,
  type FinderRow,
  type FinderVendorType,
} from './api';
import { ContactActions } from './ContactActions';

const nf = formatIndianNumber;

/** W-VND-01 vendor finder: pick a route and vehicle type, see past vendors ranked by lowest rate, contact from the row. */
export default function FinderPage() {
  const { t } = useTranslation();
  const vendorTypeOptions = useOptions('VENDOR_TYPE');
  const url = useUrlState();
  const canFlag = usePermission(['blacklist.view']);
  const v = url.values;
  const routeId = v['routeId'] || undefined;
  const vehicleTypeId = v['vehicleTypeId'] || undefined;
  const months = FINDER_MONTHS.find((m) => String(m) === v['months']) ?? 3;
  const rank = (FINDER_RANKS as readonly string[]).includes(v['rank'] ?? '')
    ? (v['rank'] as FinderRank)
    : 'lowest';
  const page = Math.max(1, Number(v['page'] ?? 1) || 1);
  const filters: FinderFilters = {
    routeId,
    vehicleTypeId,
    months,
    rank,
    vendorType: (['OWNER', 'BROKER', 'BROKER_OWNER'] as const).find((x) => x === v['vendorType']),
    q: v['q'] || undefined,
    nearby: v['nearby'] === '1' || undefined,
    includeBlacklisted: (canFlag && v['blacklisted'] === '1') || undefined,
  };
  const query = useVendorFinder(filters, page);

  const known = useRef(new Map<string, string>());
  const [, bump] = useState(0);
  const [text, setText] = useState(v['q'] ?? '');
  const debounced = useDebouncedValue(text.trim(), 350);
  useEffect(() => {
    if ((debounced || undefined) !== (v['q'] || undefined)) url.set({ q: debounced });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);
  const seed = routeId && v['rl'] ? [{ id: routeId, label: v['rl'] }] : [];
  const onRoutes = (rs: RouteOption[]) => {
    rs.forEach((r) => known.current.set(r.id, routeLabel(r)));
    bump((n) => n + 1);
  };

  const columns = useMemo<AdminColumn<FinderRow>[]>(() => {
    const rates = query.data?.ratesVisible ?? false;
    const contact = query.data?.contactVisible ?? false;
    const cols: AdminColumn<FinderRow>[] = [
      {
        key: 'rank',
        title: t('finder.col.rank'),
        width: 56,
        hideInCard: true,
        render: (r) => r.rank,
      },
      {
        key: 'vendor',
        title: t('finder.col.vendor'),
        card: 'title',
        render: (r) => (
          <Space direction="vertical" size={2}>
            <Link to={`/brokers/vendors/${r.vendorId}`}>{r.firm}</Link>
            <Space size={4} wrap>
              <VendorTypeTag type={r.type} />
              {r.baseCity && (
                <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                  {r.baseCity}
                </Typography.Text>
              )}
              {r.blacklisted && <BlacklistTag text={t('finder.blacklisted')} />}
              {r.nearby && <Tag>{t('finder.nearby', { route: r.viaRoute?.label ?? '' })}</Tag>}
            </Space>
            <VendorStars rating={r.rating} />
          </Space>
        ),
      },
    ];
    if (rates)
      cols.push(
        {
          key: 'lowest',
          title: t('finder.col.lowest'),
          align: 'right',
          render: (r) => (
            <Space direction="vertical" size={0} style={{ alignItems: 'flex-end' }}>
              <RateCell paise={r.lowestPaise} strong />
              {r.rank === 1 && rank === 'lowest' && r.lowestPaise != null && (
                <Tag color="blue" style={{ marginInlineEnd: 0 }}>
                  {t('finder.cheapest')}
                </Tag>
              )}
            </Space>
          ),
        },
        {
          key: 'avg',
          title: t('finder.col.average'),
          align: 'right',
          render: (r) => <RateCell paise={r.averagePaise} />,
        },
        {
          key: 'last',
          title: t('finder.col.last'),
          align: 'right',
          priority: 2,
          render: (r) => <RateCell paise={r.lastPaise} />,
        },
      );
    cols.push(
      {
        key: 'trips',
        title: t('finder.col.trips'),
        align: 'right',
        render: (r) => (
          <Space size={4} wrap style={{ justifyContent: 'flex-end' }}>
            {nf(r.trips)}
            {r.lowSample && <Tag style={{ marginInlineEnd: 0 }}>{t('finder.few_trips')}</Tag>}
          </Space>
        ),
      },
      {
        key: 'lastTrip',
        title: t('finder.col.last_trip'),
        priority: 2,
        render: (r) => (r.lastTripAt ? formatDate(r.lastTripAt) : t('common.dash')),
      },
      {
        key: 'quotes',
        title: t('finder.col.quotes'),
        priority: 3,
        align: 'right',
        render: (r) => `${nf(r.wins)} / ${nf(r.quotes)}`,
      },
    );
    if (contact)
      cols.push({
        key: 'contact',
        title: t('finder.col.contact'),
        card: 'actions',
        render: (r) => <ContactActions row={r} routeId={routeId} vehicleTypeId={vehicleTypeId} />,
      });
    return cols;
  }, [query.data?.ratesVisible, query.data?.contactVisible, rank, routeId, vehicleTypeId, t]);

  const both = !!routeId && !!vehicleTypeId;
  const data = query.data;

  return (
    <PageContainer title={t('finder.title')} content={t('finder.intro')}>
      <ListToolbar>
        <div style={{ minWidth: 260, flex: '1 1 260px' }}>
          <RouteSelect
            id="finder-route"
            ariaLabel={t('finder.filter.route')}
            value={routeId}
            seed={seed}
            onRoutes={onRoutes}
            placeholder={t('finder.filter.route')}
            allowClear={false}
            onChange={(id) => {
              const rid = id as string | undefined;
              url.set({ routeId: rid, rl: rid ? known.current.get(rid) : undefined });
            }}
          />
        </div>
        <div style={{ minWidth: 200, flex: '1 1 200px' }}>
          <VehicleTypeSelect
            id="finder-vehicle"
            ariaLabel={t('finder.filter.vehicle_type')}
            value={vehicleTypeId}
            placeholder={t('finder.filter.vehicle_type')}
            onChange={(id) => url.set({ vehicleTypeId: id as string | undefined })}
          />
        </div>
        <Select
          value={months}
          style={{ width: 190 }}
          aria-label={t('finder.filter.months')}
          onChange={(m) => url.set({ months: m === 3 ? undefined : m })}
          options={FINDER_MONTHS.map((m) => ({ value: m, label: t(`finder.months.${m}`) }))}
        />
        <Select
          allowClear
          value={filters.vendorType}
          style={{ width: 190 }}
          aria-label={t('finder.filter.vendor_type')}
          placeholder={t('finder.filter.vendor_type')}
          onChange={(x: FinderVendorType | undefined) => url.set({ vendorType: x })}
          options={vendorTypeOptions}
        />
        <Input.Search
          allowClear
          style={{ width: 200 }}
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label={t('finder.filter.search')}
          placeholder={t('finder.filter.search')}
        />
        <Select
          value={rank}
          style={{ width: 200 }}
          aria-label={t('finder.filter.rank')}
          onChange={(x) => url.set({ rank: x === 'lowest' ? undefined : x })}
          options={FINDER_RANKS.map((x) => ({ value: x, label: t(`finder.rank.${x}`) }))}
        />
        <Space size={6}>
          <Switch
            size="small"
            checked={v['nearby'] === '1'}
            onChange={(c) => url.set({ nearby: c ? '1' : undefined })}
            aria-label={t('finder.filter.nearby')}
          />
          <span>{t('finder.filter.nearby')}</span>
        </Space>
        {canFlag && (
          <Space size={6}>
            <Switch
              size="small"
              checked={v['blacklisted'] === '1'}
              onChange={(c) => url.set({ blacklisted: c ? '1' : undefined })}
              aria-label={t('finder.filter.blacklisted')}
            />
            <span>{t('finder.filter.blacklisted')}</span>
          </Space>
        )}
      </ListToolbar>

      {!both ? (
        <Alert type="info" showIcon message={t('finder.pick_both')} data-testid="pick-both" />
      ) : (
        <Flex vertical gap={12}>
          {data && !data.ratesVisible && (
            <Alert type="info" showIcon message={t('finder.rates_hidden')} />
          )}
          {data?.benchmark && !data.benchmark.empty && data.benchmark.m3 && (
            <Typography.Text type="secondary" data-testid="finder-benchmark">
              {t('finder.benchmark')}: <RateCell paise={data.benchmark.m3.avgPaise} />
              {' \u00B7 '}
              {t('finder.benchmark_n', { n: data.benchmark.m3.n })}
            </Typography.Text>
          )}
          {data?.empty && data.fallback ? (
            <EmptyState
              title={t('finder.empty')}
              action={
                <Space direction="vertical" align="center">
                  <Typography.Text type="secondary">{t('finder.fallback')}</Typography.Text>
                  <Link to="/brokers" data-testid="matching-link">
                    <Button type="primary">{t('finder.fallback_cta')}</Button>
                  </Link>
                </Space>
              }
            />
          ) : (
            <AdminTable<FinderRow>
              query={query}
              columns={columns}
              rowKey={(r) => r.vendorId}
              page={page}
              pageSize={25}
              onPageChange={(p) => url.set({ page: p })}
              empty={{ title: t('finder.empty') }}
              ariaLabel={t('finder.title')}
            />
          )}
        </Flex>
      )}
    </PageContainer>
  );
}
