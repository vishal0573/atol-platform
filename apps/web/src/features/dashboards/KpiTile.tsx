import { CheckCircleFilled, CloseCircleFilled, ExclamationCircleFilled } from '@ant-design/icons';
import { Card, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { formatIndianNumber } from '@atol/shared';
import { compactInr, fullInr } from '@/lib/money';
import { neutral, seriesBlue, statusColours } from '@/theme';
import type { Tile } from './api';
import { drillHref } from './drill';

export const fmtPct = (v: number | null | undefined) =>
  v === null || v === undefined ? '\u2014' : `${v}%`;

export function tileValue(tile: Tile, t: (k: string) => string): { text: string; title?: string } {
  if (tile.value === null || tile.value === undefined) return { text: '\u2014' };
  if (tile.unit === 'pct') return { text: fmtPct(tile.value) };
  if (tile.unit === 'paise')
    return { text: compactInr(tile.value, t), title: fullInr(tile.value, true) };
  return { text: formatIndianNumber(tile.value) };
}

function TargetLine({ tile }: { tile: Tile }) {
  const { t } = useTranslation();
  const tg = tile.target;
  if (!tg || tg.status === 'NONE' || tg.targetPct === null) return null;
  const ok = tg.status === 'GREEN';
  const c = ok ? statusColours.green : statusColours.red;
  const gap = Math.abs(tg.gapPct ?? 0);
  const actual = Math.min(100, Math.max(0, tile.value ?? 0));
  return (
    <div style={{ marginTop: 8 }} data-testid={`target-${tile.id}`} data-target-status={tg.status}>
      <div
        aria-hidden
        style={{ position: 'relative', height: 8, borderRadius: 4, background: neutral.grey100 }}
      >
        <div style={{ width: `${actual}%`, height: 8, borderRadius: 4, background: seriesBlue }} />
        <div
          data-testid="target-tick"
          style={{
            position: 'absolute',
            insetInlineStart: `calc(${tg.targetPct}% - 1px)`,
            top: -4,
            width: 2,
            height: 16,
            background: neutral.ink,
          }}
        />
      </div>
      <Typography.Text style={{ fontSize: 13, color: c.text }}>
        {ok ? (
          <CheckCircleFilled style={{ color: c.solid }} />
        ) : (
          <CloseCircleFilled style={{ color: c.solid }} />
        )}{' '}
        {t(ok ? 'dashboards.target.met' : 'dashboards.target.missed', {
          target: tg.targetPct,
          gap,
        })}
      </Typography.Text>
    </div>
  );
}

/** KPI tile: label, number, target marker (tick + icon + words), list link. */
export function KpiTile({ tile }: { tile: Tile }) {
  const { t } = useTranslation();
  const label = t(`dashboards.tile.${tile.id}`, { defaultValue: tile.id });
  const v = tileValue(tile, t);
  const href = drillHref(tile.drill);
  const hot = tile.status === 'RED' && !tile.target;
  return (
    <Card size="small" data-testid={`tile-${tile.id}`} style={{ height: '100%' }}>
      <Typography.Text type="secondary" style={{ fontSize: 13 }}>
        {label}
      </Typography.Text>
      <div
        title={v.title}
        data-testid={`tile-value-${tile.id}`}
        style={{ fontSize: 32, lineHeight: '40px', fontWeight: 700 }}
      >
        {v.text}
      </div>
      <TargetLine tile={tile} />
      {hot && (
        <Typography.Text style={{ color: statusColours.red.text, fontSize: 13 }}>
          <ExclamationCircleFilled style={{ color: statusColours.red.solid }} />{' '}
          {t('dashboards.needs_attention')}
        </Typography.Text>
      )}
      {href && (
        <div style={{ marginTop: 8 }}>
          <Link to={href} aria-label={t('dashboards.view_list_for', { name: label })}>
            {t('dashboards.view_list')}
          </Link>
        </div>
      )}
    </Card>
  );
}
