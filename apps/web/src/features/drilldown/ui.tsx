import { ArrowDownOutlined, ArrowUpOutlined, MinusOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';
import { statusColours, neutral } from '@/theme';
import type { Delta } from './api';

/** Change against the comparison period: arrow + signed words. More is better for every drill figure. */
export function DeltaText({ delta, points }: { delta: Delta | undefined; points?: boolean }) {
  const { t } = useTranslation();
  if (!delta || delta.abs === null) return <span>{'\u2014'}</span>;
  const dir = delta.abs > 0 ? 'up' : delta.abs < 0 ? 'down' : 'flat';
  const colour = dir === 'up' ? statusColours.green : dir === 'down' ? statusColours.red : null;
  const sign = delta.abs > 0 ? '+' : '';
  const text = points
    ? t('drill.delta.points', { v: `${sign}${Math.round(delta.abs * 10) / 10}` })
    : delta.pct === null
      ? `${sign}${delta.abs}`
      : `${sign}${delta.pct}%`;
  return (
    <span
      data-testid={`delta-${dir}`}
      style={{ color: colour?.text ?? neutral.grey700, whiteSpace: 'nowrap' }}
    >
      {dir === 'up' ? (
        <ArrowUpOutlined style={{ color: colour?.solid }} />
      ) : dir === 'down' ? (
        <ArrowDownOutlined style={{ color: colour?.solid }} />
      ) : (
        <MinusOutlined style={{ color: neutral.grey600 }} />
      )}{' '}
      {text}
      <span className="sr-only"> {t(`drill.delta.${dir}`)}</span>
    </span>
  );
}

export const pct = (v: number | null | undefined) =>
  v === null || v === undefined ? '\u2014' : `${v}%`;
