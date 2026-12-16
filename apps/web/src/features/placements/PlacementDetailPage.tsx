import {
  CheckCircleOutlined,
  CloseCircleOutlined,
  FieldTimeOutlined,
  StopOutlined,
} from '@ant-design/icons';
import { RecordHistoryButton } from '@/features/audit/RecordHistory';
import { PageContainer } from '@ant-design/pro-components';
import { Alert, Button, Card, Descriptions, Flex, Space, Tabs, Tag } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { api } from '@/api/axios';
import { QueryState } from '@/components/QueryState';
import { RateCell } from '@/components/RateCell';
import { POLL_MS, demandKeys, ifMatch } from '@/features/enquiries/api';
import { useRequirementLive } from '@/features/enquiries/live';
import { reasonLabel } from '@/features/enquiries/pickers';
import { RequestFeedbackButton } from '@/features/feedback/RequestFeedbackButton';
import { CargoTag } from '@/features/enquiries/CargoTag';
import { PriorityTag } from '@/features/enquiries/shared';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { usePermission } from '@/hooks/usePermission';
import { QuoteGridTab } from '@/features/quotes/QuoteGrid';
import { formatDateTime } from '@/lib/dates';
import { statusColours } from '@/theme';
import { AllocationLines } from './AllocationLines';
import { ReturnLoadVehiclesCard } from './ReturnLoadVehiclesCard';
import { usePlacement, type Placement } from './api';
import { PlacementStatusChip } from './shared';
import { PlacementDialogs, type Dialog } from './PlacementDialogs';
import { PlacementTokensPanel } from '@/features/legacy/PlacementTokensPanel';
import { RecipientsTab, TimelineTab } from './PlacementTabs';

/** W-PLC-03: live placement with quantities, allocation lines, outcome actions and timeline. */
export default function PlacementDetailPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const { connected } = useRequirementLive();
  const query = usePlacement(id, connected ? false : POLL_MS);
  return (
    <PageContainer
      title={query.data?.number ?? t('plc.detail.title')}
      extra={query.data ? <RecordHistoryButton entity="Placement" id={query.data.id} /> : undefined}
      breadcrumb={{
        items: [
          { title: <Link to="/placements">{t('plc.list.title')}</Link> },
          { title: query.data?.number ?? '' },
        ],
      }}
    >
      <QueryState query={query} skeleton={{ variant: 'detail' }}>
        {(p) => <Detail p={p} refetch={() => void query.refetch()} />}
      </QueryState>
    </PageContainer>
  );
}

/** Required / confirmed / selected / pending as a bar with numbers (never colour alone). */
export function QuantityBar({ p }: { p: Placement }) {
  const { t } = useTranslation();
  const q = p.quantities;
  const total = Math.max(1, q.required);
  const fill = {
    confirmed: statusColours.green.solid,
    selected: statusColours.amber.solid,
    pending: statusColours.grey.tint,
  };
  const seg = (n: number, cls: keyof typeof fill) =>
    n > 0 ? <div style={{ width: `${(n / total) * 100}%`, background: fill[cls] }} /> : null;
  const dot = (cls: keyof typeof fill) => (
    <span
      aria-hidden
      style={{
        display: 'inline-block',
        width: 10,
        height: 10,
        borderRadius: 2,
        background: fill[cls],
        border: `1px solid ${statusColours.grey.solid}`,
      }}
    />
  );
  return (
    <div data-testid="quantity-bar">
      <div
        style={{
          display: 'flex',
          height: 14,
          borderRadius: 7,
          overflow: 'hidden',
          border: `1px solid ${statusColours.grey.solid}`,
        }}
        role="img"
        aria-label={t('plc.qty.aria', {
          confirmed: q.confirmed,
          selected: q.selected,
          pending: q.pending,
          required: q.required,
        })}
      >
        {seg(q.confirmed, 'confirmed')}
        {seg(q.selected, 'selected')}
        {seg(q.pending, 'pending')}
      </div>
      <Space size="large" wrap style={{ marginTop: 8 }}>
        <span>
          <strong>{q.required}</strong> {t('plc.qty.required')}
        </span>
        <span>
          {dot('confirmed')} <strong>{q.confirmed}</strong> {t('plc.qty.confirmed')}
        </span>
        <span>
          {dot('selected')} <strong>{q.selected}</strong> {t('plc.qty.selected')}
        </span>
        <span>
          {dot('pending')} <strong>{q.pending}</strong> {t('plc.qty.pending')}
        </span>
      </Space>
    </div>
  );
}

function Detail({ p, refetch }: { p: Placement; refetch: () => void }) {
  const { t } = useTranslation();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [needsConfirm, setNeedsConfirm] = useState(false);
  const canConfirm = usePermission('placements.confirm');
  const canFail = usePermission('placements.fail');
  const canCreate = usePermission('placements.create');
  const canQuotes = usePermission('quotes.view_all');
  const has = (a: string) => p.actions.includes(a);
  const q = p.quantities;

  const act = useIdempotentMutation<{ path: string; body: object }, unknown>({
    mutationFn: async ({ path, body }, config) =>
      (
        await api.post(
          `/placements/${p.id}/${path}`,
          { version: p.version, ...body },
          ifMatch(p.version, config),
        )
      ).data,
    invalidate: [demandKeys.placements as unknown as string[]],
  });
  const close = () => setDialog(null);
  const conflict = () => {
    close();
    refetch();
  };

  return (
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      {p.overdue && <Alert type="error" showIcon message={t('plc.detail.overdue')} />}
      <Card size="small">
        <Flex justify="space-between" wrap gap={8} align="start">
          <Space wrap>
            <PlacementStatusChip p={p} />
            <PriorityTag priority={p.priority} />
            {p.enquiry && (
              <Tag>
                <Link to={`/enquiries/${p.enquiry.id}`}>{p.enquiry.number}</Link>
              </Tag>
            )}
          </Space>
          <Space
            wrap
            data-testid="placement-actions"
            role="group"
            aria-label={t('enq.detail.actions')}
          >
            <RequestFeedbackButton
              placementId={p.id}
              placementNumber={p.number}
              status={p.status}
            />
            {canConfirm && has('complete') && (
              <Button
                type="primary"
                icon={<CheckCircleOutlined />}
                disabled={act.isPending || q.confirmed === 0}
                onClick={() => setDialog('complete')}
              >
                {t('plc.action.complete')}
              </Button>
            )}
            {canCreate && has('derive') && (
              <Button icon={<FieldTimeOutlined />} onClick={() => setDialog('extend')}>
                {t('plc.action.extend')}
              </Button>
            )}
            {canFail && has('fail') && (
              <Button danger icon={<CloseCircleOutlined />} onClick={() => setDialog('fail')}>
                {t('plc.action.fail')}
              </Button>
            )}
            {canFail && has('cancel') && (
              <Button
                danger
                icon={<StopOutlined />}
                onClick={() => {
                  setNeedsConfirm(false);
                  setDialog('cancel');
                }}
              >
                {t('plc.action.cancel')}
              </Button>
            )}
          </Space>
        </Flex>
        <div style={{ margin: '16px 0' }}>
          <QuantityBar p={p} />
        </div>
        <Descriptions
          size="small"
          column={{ xs: 1, md: 2, xl: 3 }}
          items={[
            { key: 'c', label: t('enq.field.client'), children: p.client.name },
            {
              key: 'r',
              label: t('enq.field.route'),
              children: `${p.route.origin.name} → ${p.route.destination.name}`,
            },
            { key: 'v', label: t('enq.field.vehicle_type'), children: p.vehicleType.name },
            {
              key: 'cargo',
              label: t('enq.cargo.title'),
              children: (
                <Space direction="vertical" size={2}>
                  <CargoTag value={p} showSize />
                  {p.cargoWeightT != null && (
                    <span>{t('enq.cargo.weight_value', { value: Number(p.cargoWeightT) })}</span>
                  )}
                </Space>
              ),
            },
            { key: 'l', label: t('plc.field.reporting'), children: formatDateTime(p.loadingAt) },
            {
              key: 'lp',
              label: t('plc.field.loading_point'),
              children: p.loadingPoint ?? t('common.dash'),
            },
            {
              key: 'up',
              label: t('plc.field.unloading_point'),
              children: p.unloadingPoint ?? t('common.dash'),
            },
            {
              key: 'qd',
              label: t('plc.field.quote_deadline'),
              children: p.quoteDeadlineAt ? formatDateTime(p.quoteDeadlineAt) : t('common.dash'),
            },
            { key: 'd', label: t('plc.field.deadline'), children: formatDateTime(p.deadlineAt) },
            { key: 'b', label: t('enq.field.branch'), children: p.branch.name },
            { key: 'o', label: t('enq.field.owner'), children: p.owner.name },
            // confidential: absent when the server removed it
            ...(p.clientRatePaise !== undefined
              ? [
                  {
                    key: 'cr',
                    label: t('enq.field.client_rate'),
                    children: <RateCell paise={p.clientRatePaise} strong />,
                  },
                ]
              : []),
            ...(p.reason
              ? [
                  {
                    key: 'rs',
                    label: t('enq.field.reason'),
                    children: reasonLabel({ ...p.reason, code: '' }),
                  },
                ]
              : []),
            ...(p.remarks
              ? [
                  {
                    key: 'rm',
                    label: t('enq.field.remarks'),
                    span: 'filled' as const,
                    children: p.remarks,
                  },
                ]
              : []),
          ]}
        />
      </Card>

      <AllocationLines p={p} refetch={refetch} />
      <ReturnLoadVehiclesCard p={p} refetch={refetch} />

      <Tabs
        items={[
          ...(canQuotes
            ? [
                {
                  key: 'quotes',
                  label: t('quotes.tab'),
                  children: <QuoteGridTab kind="placement" id={p.id} />,
                },
              ]
            : []),
          {
            key: 'recipients',
            label: t('enq.tab.recipients'),
            children: <RecipientsTab id={p.id} />,
          },
          { key: 'timeline', label: t('enq.tab.timeline'), children: <TimelineTab id={p.id} /> },
          // trip tokens for the old system (D-113): masked, eye to show for 30 s
          {
            key: 'tokens',
            label: t('ptokens.title'),
            children: <PlacementTokensPanel placementId={p.id} />,
          },
        ]}
      />

      <PlacementDialogs
        p={p}
        dialog={dialog}
        close={close}
        conflict={conflict}
        act={act}
        needsConfirm={needsConfirm}
        setNeedsConfirm={setNeedsConfirm}
      />
    </Space>
  );
}
