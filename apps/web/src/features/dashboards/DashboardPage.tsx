import { PageContainer } from '@ant-design/pro-components';
import { Button, Col, Row, Select } from 'antd';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { EmptyState } from '@/components/EmptyState';
import { BriefingCard } from '@/features/ai/BriefingCard';
import { QueryState } from '@/components/QueryState';
import { useUrlState } from '@/hooks/useUrlState';
import { usePermission } from '@/hooks/usePermission';
import {
  DASHBOARD_KINDS,
  useDashboard,
  useRefreshAnalytics,
  type DashboardKind,
  type DashboardResponse,
} from './api';
import { DataAsOf } from './DataAsOf';
import { KpiTile } from './KpiTile';
import { PeriodFilter, periodFromUrl } from './PeriodFilter';
import {
  EnquiryFunnelCard,
  LostCard,
  MonthTrendCard,
  PlacementFunnelCard,
  VehicleShareCard,
} from './panels';
import {
  AreaBranches,
  EscalationsToMe,
  League,
  LiveRequirements,
  MessagingCost,
  MyEnquiries,
  MyTasks,
  OwnFleet,
  PendingConfirmations,
  RateVariance,
  RedItems,
  TopClients,
  Workload,
} from './sections';
import { compactInr, fullInr } from '@/lib/money';
import type { EnquiryRow, LostRow, PlacementRow, ShareRow } from './api';

const asRows = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);

function Widgets({ d }: { d: DashboardResponse }) {
  const { t } = useTranslation();
  const canCost = usePermission('comms.cost');
  const s = d.sections;
  const half = { xs: 24, xl: 12 } as const;
  const get = <T,>(k: string) => s[k] as T | undefined;
  const enquiryFunnel = get<EnquiryRow>('enquiryFunnel');
  const placementFunnel = get<PlacementRow>('placementFunnel');
  const share = get<ShareRow>('vehicleShare');
  const lost = get<LostRow[]>('lostReasons');
  const league = get<{ zones: never[]; branches: never[] }>('league');
  const live = get<Record<string, Record<string, number>>>('liveRequirements');
  const cost = get<Record<string, unknown>>('messagingCost');
  const variance = get<{ quotes: number; anomalous: number; anomalousPct: number | null }>(
    'rateVariance',
  );
  const marginTrend = get<{ month: string; marginPaise: number }[]>('marginTrend');
  const rateTrend =
    get<{ month: string; averageRatePaise: number; sampleSize: number }[]>('rateTrend');
  const fleet = get<Record<string, number>>('ownFleet');
  const branches = s['branches'];
  const regions = s['regions'];
  return (
    <Row gutter={[16, 16]} data-testid="dash-widgets">
      {d.redItems.length > 0 ? (
        <Col span={24}>
          <RedItems items={d.redItems} />
        </Col>
      ) : null}
      {s['myEnquiries'] ? (
        <Col span={24}>
          <MyEnquiries rows={asRows(s['myEnquiries'])} />
        </Col>
      ) : null}
      {s['myTasks'] ? (
        <Col span={24}>
          <MyTasks rows={asRows(s['myTasks'])} />
        </Col>
      ) : null}
      {enquiryFunnel && (
        <Col {...half}>
          <EnquiryFunnelCard row={enquiryFunnel} title={t('dashboards.funnel.enquiry')} />
        </Col>
      )}
      {placementFunnel && (
        <Col {...half}>
          <PlacementFunnelCard row={placementFunnel} title={t('dashboards.funnel.placement')} />
        </Col>
      )}
      {share && (
        <Col {...half}>
          <VehicleShareCard total={share} title={t('dashboards.sec.share')} />
        </Col>
      )}
      {lost && (
        <Col {...half}>
          <LostCard rows={lost} title={t('dashboards.sec.lost')} />
        </Col>
      )}
      {marginTrend && (
        <Col {...half}>
          <MonthTrendCard
            title={t('dashboards.sec.margin_trend')}
            yTitle={t('dashboards.trend.margin_y')}
            points={marginTrend.map((m) => ({ month: m.month, value: m.marginPaise }))}
            axis={(v) => compactInr(v, t)}
            full={(v) => fullInr(v)}
          />
        </Col>
      )}
      {rateTrend && (
        <Col {...half}>
          <MonthTrendCard
            title={t('dashboards.sec.rate_trend')}
            yTitle={t('dashboards.trend.rate_y')}
            points={rateTrend.map((m) => ({
              month: m.month,
              value: m.averageRatePaise,
              n: m.sampleSize,
            }))}
            axis={(v) => compactInr(v, t)}
            full={(v) => fullInr(v)}
          />
        </Col>
      )}
      {live && (
        <Col {...half}>
          <LiveRequirements data={live} />
        </Col>
      )}
      {cost && (
        <Col {...half}>
          <MessagingCost data={cost} canOpen={canCost} />
        </Col>
      )}
      {variance && (
        <Col {...half}>
          <RateVariance data={variance} />
        </Col>
      )}
      {league && (
        <Col span={24}>
          <League data={league} />
        </Col>
      )}
      {Array.isArray(branches) && (
        <Col span={24}>
          <AreaBranches branches={asRows(branches)} regions={asRows(regions)} />
        </Col>
      )}
      {s['topClients'] ? (
        <Col {...half}>
          <TopClients rows={asRows(s['topClients'])} />
        </Col>
      ) : null}
      {s['workload'] ? (
        <Col {...half}>
          <Workload rows={asRows(s['workload'])} />
        </Col>
      ) : null}
      {fleet && (
        <Col {...half}>
          <OwnFleet counts={fleet} free={asRows(s['freeVehicles'])} />
        </Col>
      )}
      {s['escalationsToMe'] ? (
        <Col {...half}>
          <EscalationsToMe rows={asRows(s['escalationsToMe'])} />
        </Col>
      ) : null}
      {s['pendingConfirmations'] ? (
        <Col {...half}>
          <PendingConfirmations rows={asRows(s['pendingConfirmations'])} />
        </Col>
      ) : null}
    </Row>
  );
}

/**
 * Home / overview (W-DSH-01..08): the caller's role dashboard, or `/dashboards/:kind`. Widgets the role may not see are
 * simply absent in the API response. Period, branch and the dashboard kind live in the URL; every tile and funnel
 * stage drills to the pre-filtered register.
 */
export default function DashboardPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { kind } = useParams<{ kind?: string }>();
  const url = useUrlState();
  const period = periodFromUrl(url.values);
  const isKind = (DASHBOARD_KINDS as readonly string[]).includes(kind ?? '');
  const query = useDashboard(isKind ? (kind as DashboardKind) : undefined, period);
  const senior = usePermission(['analytics.funnels']);
  const canRefresh = usePermission(['analytics.config']);
  const refresh = useRefreshAnalytics();
  const shown = query.data?.kind;

  const filter = (
    <PeriodFilter
      value={period}
      onChange={url.set}
      onReload={() => void query.refetch()}
      reloading={query.isFetching}
      extra={
        senior ? (
          <Select
            style={{ width: 220 }}
            aria-label={t('dashboards.kind.label')}
            value={isKind ? kind : '__mine'}
            onChange={(k) =>
              navigate({
                pathname: k === '__mine' ? '/' : `/dashboards/${k}`,
                search: url.search.toString(),
              })
            }
            options={[
              { value: '__mine', label: t('dashboards.kind.mine') },
              ...DASHBOARD_KINDS.map((k) => ({ value: k, label: t(`dashboards.kind.${k}`) })),
            ]}
          />
        ) : null
      }
      action={
        canRefresh ? (
          <Button loading={refresh.isPending} onClick={() => refresh.mutate()}>
            {t('dashboards.refresh_now')}
          </Button>
        ) : undefined
      }
    />
  );

  return (
    <PageContainer
      title={t('dashboards.title')}
      subTitle={shown ? t(`dashboards.kind.${shown}`) : undefined}
      extra={<DataAsOf at={query.data?.generatedAt} />}
    >
      {filter}
      <div style={{ marginBottom: 16 }}>
        <BriefingCard compact />
      </div>
      <QueryState query={query} skeleton={{ variant: 'dashboard' }} isEmpty={() => false}>
        {(d) => (
          <div
            style={{ opacity: query.isFetching && !query.isPending ? 0.6 : 1 }}
            data-testid="dashboard"
            data-kind={d.kind}
          >
            {d.tiles.length === 0 &&
            d.redItems.length === 0 &&
            Object.keys(d.sections).length === 0 ? (
              <EmptyState title={t('dashboards.empty')} />
            ) : null}
            <Row gutter={[16, 16]} style={{ marginBottom: 16 }} data-testid="tiles">
              {d.tiles.map((tile) => (
                <Col key={tile.id} xs={24} sm={12} lg={8} xl={6}>
                  <KpiTile tile={tile} />
                </Col>
              ))}
            </Row>
            <Widgets d={d} />
          </div>
        )}
      </QueryState>
    </PageContainer>
  );
}
