import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  ClockCircleOutlined,
  HistoryOutlined,
  MinusOutlined,
} from '@ant-design/icons';
import { Card, Space, Tag, Tooltip, Typography } from 'antd';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { RateCell } from '@/components/RateCell';
import { StatusChip } from '@/components/StatusChip';
import { formatDate } from '@/lib/dates';
import { statusColours, type StatusColour } from '@/theme';
import type { Benchmark, ContactStatus, QuoteStatus, Variance, VarianceBand } from './api';

const BAND_COLOUR: Record<Exclude<VarianceBand, 'NONE'>, StatusColour> = {
  GREEN: 'green',
  AMBER: 'amber',
  RED: 'red',
};
const BAND_ICON = {
  GREEN: <ArrowDownOutlined />,
  AMBER: <ArrowUpOutlined />,
  RED: <ArrowUpOutlined />,
} as const;

/** Signed percentage with at most one decimal: +8.5%, -2%, 0%. */
export const signedPct = (p: number): string => {
  const r = Math.round(p * 10) / 10;
  return `${r > 0 ? '+' : ''}${r}%`;
};

export function QuoteStatusChip({ status }: { status: QuoteStatus }) {
  return <StatusChip entity="quote" status={status.toLowerCase() as Lowercase<QuoteStatus>} />;
}

export function ContactChip({ status }: { status: ContactStatus | null }) {
  const { t } = useTranslation();
  if (!status) return <Typography.Text type="secondary">{t('common.dash')}</Typography.Text>;
  return (
    <StatusChip entity="vendor_contact" status={status.toLowerCase() as Lowercase<ContactStatus>} />
  );
}

/**
 * Rate against the benchmark: band colour (green at or below, amber up to 10 percent above, red beyond;
 * thresholds come from the API's `band`), arrow icon and the signed percentage as text, so colour is never alone.
 */
export function VarianceTag({ variance }: { variance: Variance | null | undefined }) {
  const { t } = useTranslation();
  const pct = variance?.basis ? variance[variance.basis] : null;
  if (!variance || variance.band === 'NONE' || pct === null || !variance.basis) {
    return (
      <Tooltip title={t('quotes.variance.none')}>
        <Typography.Text type="secondary" aria-label={t('quotes.variance.none')}>
          <MinusOutlined /> {t('common.dash')}
        </Typography.Text>
      </Tooltip>
    );
  }
  const c = statusColours[BAND_COLOUR[variance.band]];
  const basis = t(`quotes.variance.basis.${variance.basis}`);
  return (
    <Tooltip title={t('quotes.variance.tip', { basis })}>
      <Tag
        data-testid="variance-tag"
        data-band={variance.band}
        icon={BAND_ICON[variance.band]}
        style={{
          background: c.tint,
          borderColor: c.solid,
          color: c.text,
          marginInlineEnd: 0,
          fontVariantNumeric: 'tabular-nums',
          whiteSpace: 'nowrap',
        }}
      >
        {signedPct(pct)}
        <span className="sr-only"> {t(`quotes.variance.band.${variance.band}`)}</span>
      </Tag>
    </Tooltip>
  );
}

export function LateTag() {
  const { t } = useTranslation();
  const c = statusColours.orange;
  return (
    <Tag
      icon={<ClockCircleOutlined />}
      style={{ background: c.tint, borderColor: c.solid, color: c.text, marginInlineEnd: 0 }}
    >
      {t('quotes.late')}
    </Tag>
  );
}

export function RevisedTag({ n, onClick }: { n: number; onClick?: () => void }) {
  const { t } = useTranslation();
  const c = statusColours.grey;
  return (
    <Tag
      icon={<HistoryOutlined />}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={(e) => {
        if (onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick();
        }
      }}
      style={{
        background: c.tint,
        borderColor: c.solid,
        color: c.text,
        marginInlineEnd: 0,
        cursor: onClick ? 'pointer' : undefined,
      }}
    >
      {t('quotes.revised', { n })}
    </Tag>
  );
}

/** Dashed legend line that states the numeric band thresholds (design 03 s7.1). */
export function VarianceLegend() {
  const { t } = useTranslation();
  return (
    <Space size={[12, 4]} wrap style={{ fontSize: 12 }} data-testid="variance-legend">
      {(['GREEN', 'AMBER', 'RED'] as const).map((b) => {
        const c = statusColours[BAND_COLOUR[b]];
        return (
          <span key={b}>
            <Tag
              icon={BAND_ICON[b]}
              style={{
                background: c.tint,
                borderColor: c.solid,
                color: c.text,
                marginInlineEnd: 4,
              }}
            >
              {t(`quotes.variance.band.${b}`)}
            </Tag>
            <Typography.Text type="secondary">{t(`quotes.variance.rule.${b}`)}</Typography.Text>
          </span>
        );
      })}
    </Space>
  );
}

export function BenchTile({
  label,
  paise,
  sub,
  testId,
}: {
  label: string;
  paise: number | null | undefined;
  sub?: React.ReactNode;
  testId?: string;
}) {
  return (
    <Card size="small" data-testid={testId} styles={{ body: { padding: 12 } }}>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        {label}
      </Typography.Text>
      <div style={{ fontSize: 20, fontWeight: 600, lineHeight: 1.3 }}>
        <RateCell paise={paise} tabular={false} />
      </div>
      {sub && <div style={{ fontSize: 12 }}>{sub}</div>}
    </Card>
  );
}

/** "n = 14" with the low-sample badge when the API says so. */
export function SampleNote({ n, low }: { n: number; low: boolean }) {
  const { t } = useTranslation();
  return (
    <Space size={4} wrap>
      <Typography.Text type="secondary">{t('quotes.bench.n', { n })}</Typography.Text>
      {low && (
        <Tag
          style={{
            background: statusColours.amber.tint,
            borderColor: statusColours.amber.solid,
            color: statusColours.amber.text,
            marginInlineEnd: 0,
          }}
        >
          {t('quotes.bench.low_sample')}
        </Tag>
      )}
    </Space>
  );
}

export const lastPlacedSub = (b: Benchmark | null | undefined, t: TFunction) =>
  b?.last
    ? t('quotes.bench.on', { date: formatDate(b.last.placedAt) }) +
      (b.last.old ? ` - ${t('quotes.bench.old')}` : '')
    : t('quotes.bench.no_history');
