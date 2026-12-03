import { EnvironmentOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Alert, Flex, Segmented, Select, Skeleton, Tag, Typography } from 'antd';
import { lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { ListToolbar } from '@/components/ListToolbar';
import { QueryState } from '@/components/QueryState';
import { StatusChip } from '@/components/StatusChip';
import { useBranches } from '@/features/supply/api';
import {
  entityPath,
  mapsKey,
  useMapPoints,
  type MapFilters,
  type MapKind,
  type MapPoints,
  type MapRequirement,
  type MapVendor,
  type MapVendorType,
} from './api';

const GoogleMapView = lazy(() => import('./GoogleMapView'));

/** W-FLT-03 / ATOL-630: vendors and open requirements on a map, with the same data as lists when maps are off. */
export default function MapsPage() {
  const { t } = useTranslation();
  const [kind, setKind] = useState<MapKind>('all');
  const [vendorType, setVendorType] = useState<MapVendorType>();
  const [branchId, setBranchId] = useState<string>();
  const branches = useBranches();
  const filters: MapFilters = { kind, vendorType, branchId };
  const points = useMapPoints(filters);
  const key = mapsKey();
  const filtered = kind !== 'all' || !!vendorType || !!branchId;
  const reset = () => {
    setKind('all');
    setVendorType(undefined);
    setBranchId(undefined);
  };

  return (
    <PageContainer title={t('maps.title')}>
      <ListToolbar>
        <Segmented
          value={kind}
          onChange={(v) => setKind(v as MapKind)}
          options={[
            { value: 'all', label: t('maps.kind.all') },
            { value: 'vendors', label: t('maps.kind.vendors') },
            { value: 'requirements', label: t('maps.kind.requirements') },
          ]}
          aria-label={t('maps.filter.kind')}
        />
        <Select
          allowClear
          style={{ minWidth: 180 }}
          placeholder={t('maps.filter.vendor_type')}
          aria-label={t('maps.filter.vendor_type')}
          value={vendorType}
          disabled={kind === 'requirements'}
          onChange={setVendorType}
          options={(['OWNER', 'BROKER', 'BROKER_OWNER'] as const).map((v) => ({
            value: v,
            label: t(`maps.vendor_type.${v}`),
          }))}
        />
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          style={{ minWidth: 200 }}
          placeholder={t('maps.filter.branch')}
          aria-label={t('maps.filter.branch')}
          value={branchId}
          onChange={setBranchId}
          options={(branches.data?.data ?? []).map((b) => ({ value: b.id, label: b.name }))}
        />
      </ListToolbar>
      {!key && (
        <Alert
          type="info"
          showIcon
          icon={<EnvironmentOutlined />}
          style={{ marginBottom: 16 }}
          message={t('maps.not_configured.title')}
          description={t('maps.not_configured.body')}
          data-testid="maps-disabled"
        />
      )}
      <QueryState
        query={points}
        isEmpty={(d) => d.vendors.length + d.requirements.length + d.notOnMap.length === 0}
        empty={{ filtered, onClearFilters: reset, title: filtered ? undefined : t('maps.empty') }}
        skeleton={{ variant: 'dashboard' }}
      >
        {(d) => (
          <Flex vertical gap={24}>
            {key && (
              <Suspense fallback={<Skeleton active paragraph={{ rows: 8 }} />}>
                <GoogleMapView apiKey={key} points={d} />
              </Suspense>
            )}
            <Lists d={d} showVendors={kind !== 'requirements'} showReqs={kind !== 'vendors'} />
          </Flex>
        )}
      </QueryState>
    </PageContainer>
  );
}

function Lists({
  d,
  showVendors,
  showReqs,
}: {
  d: MapPoints;
  showVendors: boolean;
  showReqs: boolean;
}) {
  const { t } = useTranslation();
  const vendorCols: AdminColumn<MapVendor>[] = [
    {
      key: 'firm',
      title: t('maps.col.vendor'),
      card: 'title',
      render: (v) => <Link to={entityPath('VENDOR', v.id)}>{v.firm}</Link>,
    },
    {
      key: 'type',
      title: t('maps.col.type'),
      card: 'badge',
      render: (v) => <Tag>{t(`maps.vendor_type.${v.type}`)}</Tag>,
    },
    { key: 'loc', title: t('maps.col.location'), render: (v) => v.location ?? '-' },
    {
      key: 'score',
      title: t('maps.col.score'),
      priority: 2,
      hideInCard: (v) => v.score === null,
      render: (v) => (v.score === null ? '-' : v.score),
    },
  ];
  const reqCols: AdminColumn<MapRequirement>[] = [
    {
      key: 'no',
      title: t('maps.col.requirement'),
      card: 'title',
      render: (r) => <Link to={entityPath(r.kind, r.id)}>{r.number}</Link>,
    },
    {
      key: 'kind',
      title: t('maps.col.kind'),
      card: 'badge',
      render: (r) => <Tag>{t(`maps.req_kind.${r.kind}`)}</Tag>,
    },
    {
      key: 'route',
      title: t('maps.col.route'),
      render: (r) => `${r.origin.name} - ${r.destination.name}`,
    },
    {
      key: 'status',
      title: t('maps.col.status'),
      priority: 2,
      render: (r) => (
        <StatusChip
          entity={r.kind === 'ENQUIRY' ? 'enquiry' : 'placement'}
          status={r.status.toLowerCase() as 'draft'}
        />
      ),
    },
  ];
  return (
    <>
      {showVendors && (
        <section aria-labelledby="maps-vendors">
          <Typography.Title level={5} id="maps-vendors">
            {t('maps.vendors_list', { count: d.vendors.length })}
          </Typography.Title>
          <AdminTable<MapVendor>
            ariaLabel={t('maps.vendors_list', { count: d.vendors.length })}
            query={{
              data: { data: d.vendors },
              isPending: false,
              isError: false,
              error: null,
              refetch: () => undefined,
            }}
            columns={vendorCols}
            rowKey={(v) => v.id}
            pageSize={10}
            empty={{ title: t('maps.no_vendors') }}
          />
        </section>
      )}
      {showReqs && (
        <section aria-labelledby="maps-reqs">
          <Typography.Title level={5} id="maps-reqs">
            {t('maps.reqs_list', { count: d.requirements.length })}
          </Typography.Title>
          <AdminTable<MapRequirement>
            ariaLabel={t('maps.reqs_list', { count: d.requirements.length })}
            query={{
              data: { data: d.requirements },
              isPending: false,
              isError: false,
              error: null,
              refetch: () => undefined,
            }}
            columns={reqCols}
            rowKey={(r) => `${r.kind}-${r.id}`}
            pageSize={10}
            empty={{ title: t('maps.no_reqs') }}
          />
        </section>
      )}
      {d.notOnMap.length > 0 && (
        <Alert
          type="warning"
          showIcon
          message={t('maps.not_on_map', { count: d.notOnMap.length })}
          description={
            <Flex gap={8} wrap>
              {d.notOnMap.map((n) => (
                <Link key={`${n.kind}-${n.id}`} to={entityPath(n.kind, n.id)}>
                  {n.label}
                </Link>
              ))}
            </Flex>
          }
        />
      )}
    </>
  );
}
