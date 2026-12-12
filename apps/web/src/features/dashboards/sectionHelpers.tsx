import type { TFunction } from 'i18next';
import { Card, Space } from 'antd';
import type { ReactNode } from 'react';
import { formatIndianNumber } from '@atol/shared';
import { zoneColours, zoneKey } from '@/theme';

export const nf = formatIndianNumber;
export const dash = '\u2014';

export type Rows = Record<string, unknown>[];
export const arr = (v: unknown): Rows => (Array.isArray(v) ? (v as Rows) : []);
export const str = (v: unknown): string => (v === null || v === undefined ? dash : String(v));
export const num = (v: unknown): number => (typeof v === 'number' ? v : Number(v ?? 0));

export function Block({
  title,
  children,
  extra,
  testId,
}: {
  title: ReactNode;
  children: ReactNode;
  extra?: ReactNode;
  testId?: string;
}) {
  return (
    <Card size="small" title={title} extra={extra} data-testid={testId} style={{ height: '100%' }}>
      {children}
    </Card>
  );
}

export function dueText(sec: number | null | undefined, t: TFunction): string {
  if (sec === null || sec === undefined) return dash;
  const abs = Math.abs(sec);
  const unit = abs >= 7200 ? 'h' : 'm';
  const n = unit === 'h' ? Math.round(abs / 3600) : Math.max(1, Math.round(abs / 60));
  return t(sec < 0 ? `dashboards.due.over_${unit}` : `dashboards.due.in_${unit}`, { n });
}

export type T = (key: string, o?: Record<string, unknown>) => string;

/** "Collect quotes · ENQ-12": the task, then the enquiry or placement number (or the kind of record when it has none). */
export function taskRef(type: string, number: unknown, entity: unknown, t: T): string {
  const what = type && type !== dash ? t(`tasks.type.${type}`, { defaultValue: type }) : '';
  const ref = number
    ? String(number)
    : entity
      ? t(`dashboards.entity.${String(entity)}`, { defaultValue: '' })
      : '';
  return [what, ref].filter(Boolean).join(' · ') || dash;
}

export function ZoneBadge({ name }: { name: string }) {
  const k = zoneKey(name);
  if (!k) return <span>{name}</span>;
  const c = zoneColours[k];
  return (
    <Space size={6}>
      <span
        aria-hidden
        style={{
          display: 'inline-block',
          width: 20,
          height: 20,
          lineHeight: '20px',
          textAlign: 'center',
          borderRadius: 4,
          background: c.tint,
          border: `1px solid ${c.solid}`,
          fontSize: 12,
          fontWeight: 700,
        }}
      >
        {k[0]?.toUpperCase()}
      </span>
      {name}
    </Space>
  );
}
