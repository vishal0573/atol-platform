import { MoneyInput } from '@/components/MoneyInput';
import { brand } from '@/theme';
import { CheckOutlined, CloseOutlined, WarningOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import {
  Alert,
  App,
  Button,
  Card,
  Flex,
  Modal,
  Pagination,
  Radio,
  Segmented,
  Space,
  Switch,
  Tag,
  Typography,
} from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { formatInr, paiseToRupees, rupeesToPaise } from '@atol/shared';
import { api } from '@/api/axios';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';
import { QueryState } from '@/components/QueryState';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { usePermission } from '@/hooks/usePermission';
import { formatDateTime } from '@/lib/dates';
import {
  draftKeys,
  targetOf,
  useDrafts,
  type DraftStatus,
  type Outlier,
  type RateDraft,
} from './api';

/** Benchmark comparison with icon and words: never colour alone. */
export function OutlierFlag({ outlier }: { outlier: Outlier | null }) {
  const { t } = useTranslation();
  if (!outlier || outlier.level === 'NONE') return null;
  if (outlier.level === 'NO_BENCHMARK' || outlier.level === 'LOW_SAMPLE')
    return <Tag>{t(`ratedrafts.outlier.${outlier.level}`)}</Tag>;
  const strong = outlier.level === 'STRONG';
  return (
    <Tag color={strong ? 'error' : 'warning'} icon={<WarningOutlined />} data-testid="outlier-flag">
      {t(strong ? 'ratedrafts.outlier.strong' : 'ratedrafts.outlier.warn', {
        pct: Math.abs(outlier.variancePct ?? 0),
        dir: t(`ratedrafts.dir.${outlier.direction ?? 'HIGH'}`),
        ref: outlier.referencePaise ? formatInr(outlier.referencePaise) : '-',
      })}
    </Tag>
  );
}

/** W-WAP rate drafts: a rate read from a WhatsApp reply is never a quote until a person confirms it. */
export default function RateDraftsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id: focusId } = useParams();
  const [status, setStatus] = useState<DraftStatus>('DRAFT');
  const [flagged, setFlagged] = useState(false);
  const [page, setPage] = useState(1);
  const q = useDrafts({ status, flagged: flagged || undefined, page, pageSize: 20 });

  return (
    <PageContainer title={t('ratedrafts.title')} onBack={() => navigate('/whatsapp')}>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message={t('ratedrafts.never_quote')}
      />
      <Flex gap={12} wrap align="center" style={{ marginBottom: 16 }}>
        <Segmented
          value={status}
          onChange={(v) => {
            setStatus(v as DraftStatus);
            setPage(1);
          }}
          options={(['DRAFT', 'CONFIRMED', 'DISMISSED'] as const).map((s) => ({
            value: s,
            label: t(`ratedrafts.status.${s}`),
          }))}
          aria-label={t('ratedrafts.title')}
        />
        <Space>
          <Switch
            checked={flagged}
            onChange={(v) => {
              setFlagged(v);
              setPage(1);
            }}
            aria-label={t('ratedrafts.flagged_only')}
          />
          <span>{t('ratedrafts.flagged_only')}</span>
        </Space>
      </Flex>
      <QueryState
        query={q}
        isEmpty={(d) => d.data.length === 0}
        empty={{
          filtered: flagged,
          onClearFilters: () => setFlagged(false),
          title: flagged ? undefined : t('ratedrafts.empty'),
        }}
        skeleton={{ variant: 'list', rows: 4 }}
      >
        {(d) => (
          <Flex vertical gap={12}>
            {d.data.map((row) => (
              <DraftCard key={row.id} d={row} focused={row.id === focusId} />
            ))}
            {d.meta.total > 20 && (
              <Pagination
                current={page}
                pageSize={20}
                total={d.meta.total}
                showSizeChanger={false}
                onChange={setPage}
                align="center"
              />
            )}
          </Flex>
        )}
      </QueryState>
    </PageContainer>
  );
}

function DraftCard({ d, focused }: { d: RateDraft; focused: boolean }) {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  const canConfirm = usePermission('quotes.assist');
  const canDismiss = usePermission('wa.reply');
  const [rupees, setRupees] = useState<number | null>(paiseToRupees(d.ratePaise));
  const [pick, setPick] = useState<string | undefined>(() => {
    const tg = targetOf(d);
    return tg?.id;
  });
  const [strong, setStrong] = useState<number | null>(null);
  const cands = d.candidates ?? [];
  const pending = d.status === 'DRAFT';

  const confirm = useIdempotentMutation<{ confirmOutlier?: boolean }, unknown>({
    mutationFn: async (extra, config) => {
      const c = cands.find((x) => x.id === pick);
      return (
        await api.post(
          '/quotes/from-whatsapp',
          {
            draftId: d.id,
            ...(c ? (c.kind === 'placement' ? { placementId: c.id } : { enquiryId: c.id }) : {}),
            ...(rupees !== null && rupeesToPaise(rupees) !== d.ratePaise
              ? { ratePaise: rupeesToPaise(rupees) }
              : {}),
            ...extra,
          },
          config,
        )
      ).data;
    },
    invalidate: [draftKeys.all as unknown as string[]],
    onSuccess: () => notify.success(t('ratedrafts.confirmed')),
  });
  const dismiss = useIdempotentMutation<void, unknown>({
    mutationFn: async (_v, config) =>
      (await api.post(`/wa/rate-drafts/${d.id}/dismiss`, {}, config)).data,
    invalidate: [draftKeys.all as unknown as string[]],
    onSuccess: () => notify.success(t('ratedrafts.dismissed')),
  });

  const doConfirm = async (extra: { confirmOutlier?: boolean } = {}) => {
    try {
      await confirm.mutateAsync(extra);
    } catch (e) {
      const err = toAppError(e);
      if (err.code === 'CONFIRMATION_REQUIRED') setStrong(Number(err.params['variancePct'] ?? 0));
    }
  };

  const needsTarget = cands.length > 1 && !pick && !d.placementId && !d.enquiryId;

  return (
    <Card
      size="small"
      data-testid="rate-draft"
      style={focused ? { borderColor: brand.blueAction, borderWidth: 2 } : undefined}
    >
      <Flex justify="space-between" gap={8} wrap align="start">
        <Typography.Text strong>{d.vendor ?? '-'}</Typography.Text>
        <Space size={4} wrap>
          <OutlierFlag outlier={d.outlier} />
          <Tag>{t(`ratedrafts.status.${d.status}`)}</Tag>
        </Space>
      </Flex>
      {d.messageText && (
        <Typography.Paragraph
          type="secondary"
          style={{ margin: '6px 0', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
        >
          &ldquo;{d.messageText}&rdquo;
        </Typography.Paragraph>
      )}
      <Flex gap={16} wrap align="center">
        <span>
          {t('ratedrafts.read_rate')}: <strong>{formatInr(d.ratePaise)}</strong>
        </span>
        <Typography.Text type="secondary">
          {t(`ratedrafts.method.${d.method}`, { defaultValue: d.method })} ·{' '}
          {t('ratedrafts.confidence', { pct: Math.round(d.confidence * 100) })}
        </Typography.Text>
        <Typography.Text type="secondary">{formatDateTime(d.createdAt)}</Typography.Text>
        <Link to={`/whatsapp/${d.conversationId}`}>{t('ratedrafts.open_chat')}</Link>
      </Flex>
      {d.outlier?.referencePaise &&
        d.outlier.level !== 'NONE' &&
        d.outlier.level !== 'NO_BENCHMARK' && (
          <Typography.Text type="secondary" style={{ display: 'block', marginTop: 4 }}>
            {t('ratedrafts.benchmark', {
              ref: formatInr(d.outlier.referencePaise),
              n: d.outlier.sampleSize,
            })}
          </Typography.Text>
        )}
      {pending && (
        <>
          {cands.length > 1 && !d.placementId && !d.enquiryId && (
            <div style={{ marginTop: 8 }}>
              <Typography.Text>{t('ratedrafts.pick_requirement')}</Typography.Text>
              <Radio.Group
                style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4 }}
                value={pick}
                onChange={(e) => setPick(e.target.value)}
                options={cands.map((c) => ({
                  value: c.id,
                  label: `${c.number} · ${c.route} · ${c.vehicle} x${c.qty}`,
                }))}
              />
            </div>
          )}
          {cands.length === 0 && !d.placementId && !d.enquiryId && (
            <Alert
              type="warning"
              showIcon
              style={{ marginTop: 8 }}
              message={t('ratedrafts.no_requirement')}
            />
          )}
          {canConfirm && (
            <Flex gap={8} align="center" wrap style={{ marginTop: 8 }}>
              <label htmlFor={`rate-${d.id}`}>{t('ratedrafts.correct_rate')}</label>
              <MoneyInput
                id={`rate-${d.id}`}
                min={1}
                max={100_000_000}
                value={rupees}
                onChange={setRupees}
                style={{ width: 160 }}
              />
            </Flex>
          )}
          <Flex gap={8} wrap style={{ marginTop: 12 }}>
            {canConfirm && (
              <Button
                type="primary"
                icon={<CheckOutlined />}
                loading={confirm.isPending}
                disabled={
                  needsTarget ||
                  rupees === null ||
                  (cands.length === 0 && !d.placementId && !d.enquiryId)
                }
                onClick={() => void doConfirm()}
              >
                {t('ratedrafts.confirm')}
              </Button>
            )}
            {canDismiss && (
              <Button
                icon={<CloseOutlined />}
                loading={dismiss.isPending}
                onClick={() =>
                  modal.confirm({
                    title: t('ratedrafts.dismiss_title'),
                    content: t('ratedrafts.dismiss_body'),
                    okText: t('ratedrafts.dismiss'),
                    cancelText: t('common.button.cancel'),
                    onOk: () => dismiss.mutateAsync(),
                  })
                }
              >
                {t('ratedrafts.dismiss')}
              </Button>
            )}
          </Flex>
        </>
      )}
      {d.status === 'CONFIRMED' && d.quoteId && (
        <Typography.Text type="secondary" style={{ display: 'block', marginTop: 8 }}>
          {t('ratedrafts.became_quote')}
        </Typography.Text>
      )}
      <Modal
        open={strong !== null}
        title={t('ratedrafts.strong_title')}
        okText={t('ratedrafts.strong_ok')}
        okButtonProps={{ danger: true }}
        cancelText={t('ratedrafts.strong_back')}
        confirmLoading={confirm.isPending}
        onCancel={() => setStrong(null)}
        onOk={async () => {
          await doConfirm({ confirmOutlier: true });
          setStrong(null);
        }}
      >
        <Alert
          type="warning"
          showIcon
          message={t('ratedrafts.strong_body', { pct: Math.abs(strong ?? 0) })}
        />
      </Modal>
    </Card>
  );
}
