import { PageContainer } from '@ant-design/pro-components';
import { Card, Col, Row, Segmented, Select, Table } from 'antd';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { formatIndianNumber } from '@atol/shared';
import { QueryState } from '@/components/QueryState';
import { usePermission } from '@/hooks/usePermission';
import { useUrlState } from '@/hooks/useUrlState';
import {
  useEnquiryFunnel,
  useLostBusiness,
  usePlacementFunnel,
  useRefreshAnalytics,
  useVehicleShare,
  type GroupBy,
} from './api';
import { DataAsOf, oldestRefresh } from './DataAsOf';
import { drillHref } from './drill';
import { fmtPct } from './KpiTile';
import { PeriodFilter, periodFromUrl } from './PeriodFilter';
import { EnquiryFunnelCard, LostCard, PlacementFunnelCard, VehicleShareCard } from './panels';
import { Button } from 'antd';

const GROUPS: GroupBy[] = ['none', 'branch', 'region', 'zone', 'employee', 'month', 'day'];
const nf = formatIndianNumber;

/** W-ANA-02 Funnels: enquiry and placement funnels against target, vehicle share and lost business for any period and group. */
export default function FunnelsPage() {
  const { t } = useTranslation();
  const url = useUrlState();
  const period = periodFromUrl(url.values);
  const groupBy = (GROUPS as string[]).includes(url.values['groupBy'] ?? '')
    ? (url.values['groupBy'] as GroupBy)
    : 'none';
  const unit = url.values['unit'] === 'vehicles' ? 'vehicles' : 'placements';
  const lostBy =
    (['reason', 'client', 'month'] as const).find((x) => x === url.values['lostBy']) ?? 'reason';
  const lostKind =
    url.values['lostKind'] === 'PLACEMENT_FAILED' ? 'PLACEMENT_FAILED' : 'ENQUIRY_LOST';
  const shareGroup = groupBy === 'branch' || groupBy === 'month' ? groupBy : 'none';

  const enq = useEnquiryFunnel({ ...period, groupBy });
  const plc = usePlacementFunnel({ ...period, groupBy, unit });
  const share = useVehicleShare({ ...period, groupBy: shareGroup });
  const lost = useLostBusiness({ ...period, by: lostBy, kind: lostKind });
  const canRefresh = usePermission(['analytics.config']);
  const refresh = useRefreshAnalytics();
  const fresh = oldestRefresh(enq.data?.freshness);
  const reload = () => {
    void enq.refetch();
    void plc.refetch();
    void share.refetch();
    void lost.refetch();
  };

  return (
    <PageContainer
      title={t('dashboards.funnels.title')}
      content={t('dashboards.funnels.intro')}
      extra={<DataAsOf at={fresh.at} never={fresh.never} />}
    >
      <PeriodFilter
        value={period}
        onChange={url.set}
        onReload={reload}
        reloading={enq.isFetching || plc.isFetching}
        extra={
          <>
            <Select
              style={{ width: 190 }}
              value={groupBy}
              aria-label={t('dashboards.filter.group_by')}
              onChange={(v) => url.set({ groupBy: v === 'none' ? undefined : v })}
              options={GROUPS.map((g) => ({ value: g, label: t(`dashboards.group.${g}`) }))}
            />
            <Segmented
              value={unit}
              aria-label={t('dashboards.filter.unit')}
              onChange={(v) => url.set({ unit: v === 'placements' ? undefined : String(v) })}
              options={[
                { value: 'placements', label: t('dashboards.unit.placements') },
                { value: 'vehicles', label: t('dashboards.unit.vehicles') },
              ]}
            />
          </>
        }
        action={
          canRefresh ? (
            <Button loading={refresh.isPending} onClick={() => refresh.mutate()}>
              {t('dashboards.refresh_now')}
            </Button>
          ) : undefined
        }
      />
      <Row gutter={[16, 16]}>
        <Col xs={24} xl={12}>
          <QueryState query={enq} skeleton={{ variant: 'detail' }} isEmpty={() => false}>
            {(d) => (
              <EnquiryFunnelCard
                row={d.total}
                title={t('dashboards.funnel.enquiry')}
                note={d.note}
              />
            )}
          </QueryState>
        </Col>
        <Col xs={24} xl={12}>
          <QueryState query={plc} skeleton={{ variant: 'detail' }} isEmpty={() => false}>
            {(d) => (
              <PlacementFunnelCard
                row={d.total}
                title={t('dashboards.funnel.placement')}
                note={d.note}
              />
            )}
          </QueryState>
        </Col>
        {groupBy !== 'none' && (
          <Col span={24}>
            <Card
              size="small"
              title={t('dashboards.funnels.by_group', { group: t(`dashboards.group.${groupBy}`) })}
              data-testid="group-table"
            >
              <QueryState
                query={enq}
                skeleton={{ variant: 'list' }}
                isEmpty={(d) => d.data.length === 0}
                empty={{ title: t('dashboards.funnels.no_groups') }}
              >
                {(d) => (
                  <Table
                    size="small"
                    pagination={false}
                    rowKey={(r) => r.key ?? 'none'}
                    dataSource={d.data}
                    scroll={{ x: 'max-content' }}
                    columns={[
                      {
                        title: t(`dashboards.group.${groupBy}`),
                        render: (_v, r) => r.label ?? t('dashboards.lost.unspecified'),
                      },
                      {
                        title: t('dashboards.stage.received'),
                        align: 'right',
                        render: (_v, r) => nf(r.counts['received'] ?? 0),
                      },
                      {
                        title: t('dashboards.stage.converted'),
                        align: 'right',
                        render: (_v, r) =>
                          `${nf(r.counts['converted'] ?? 0)} (${fmtPct(r.rates.conversionPct)})`,
                      },
                      {
                        title: t('dashboards.rate.rate_sent_in_time'),
                        align: 'right',
                        render: (_v, r) => fmtPct(r.rates.rateSentInTimePct),
                      },
                      {
                        title: '',
                        render: (_v, r) => {
                          const h = drillHref(r.stages[0]?.drill);
                          return h ? <Link to={h}>{t('dashboards.view_list')}</Link> : null;
                        },
                      },
                    ]}
                  />
                )}
              </QueryState>
            </Card>
          </Col>
        )}
        <Col xs={24} xl={12}>
          <QueryState query={share} skeleton={{ variant: 'detail' }} isEmpty={() => false}>
            {(d) => (
              <VehicleShareCard total={d.total} groups={d.data} title={t('dashboards.sec.share')} />
            )}
          </QueryState>
        </Col>
        <Col xs={24} xl={12}>
          <QueryState query={lost} skeleton={{ variant: 'detail' }} isEmpty={() => false}>
            {(d) => <LostCard rows={d.data} total={d.total} title={t('dashboards.sec.lost')} />}
          </QueryState>
          <div style={{ marginTop: 8 }}>
            <Segmented
              size="small"
              value={lostBy}
              aria-label={t('dashboards.filter.lost_by')}
              onChange={(v) => url.set({ lostBy: v === 'reason' ? undefined : String(v) })}
              options={(['reason', 'client', 'month'] as const).map((x) => ({
                value: x,
                label: t(`dashboards.lost.by_${x}`),
              }))}
            />{' '}
            <Segmented
              size="small"
              value={lostKind}
              aria-label={t('dashboards.filter.lost_kind')}
              onChange={(v) => url.set({ lostKind: v === 'ENQUIRY_LOST' ? undefined : String(v) })}
              options={[
                { value: 'ENQUIRY_LOST', label: t('dashboards.lost.kind_enquiry') },
                { value: 'PLACEMENT_FAILED', label: t('dashboards.lost.kind_placement') },
              ]}
            />
          </div>
        </Col>
      </Row>
    </PageContainer>
  );
}
