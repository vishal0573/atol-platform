import type { TFunction } from 'i18next';
import { CheckCircleFilled, MinusCircleOutlined } from '@ant-design/icons';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Tag } from 'antd';
import { formatIndianNumber } from '@atol/shared';
import { StatusChip } from '@/components/StatusChip';
import { enquiryStatusKey, type EnquiryStatus } from '@/features/enquiries/api';
import { SourceTag } from '@/features/enquiries/SourceTag';
import { formatDateTime } from '@/lib/dates';
import { fullInr } from '@/lib/money';
import { statusColours } from '@/theme';
import type { ColType, RegisterName, RegisterRow } from './api';

/** Where each column's value lives in a row (mirrors the API's register-columns.ts `path`; `columns[]` carries only key + type). */
const PATHS: Record<string, string> = {
  client: 'client.name',
  branch: 'branch.name',
  owner: 'owner.name',
  marketing_person: 'owner.name',
  routes: 'routesText',
  vehicle_types: 'vehicleTypesText',
  quotes: 'quotesCount',
  created_at: 'createdAt',
  first_quote_at: 'firstQuoteAt',
  rate_sent_at: 'rateSentAt',
  rate_sent_late: 'rateSentLate',
  reason: 'reason.label',
  closed_at: 'closedAt',
  client_rate: 'clientRatePaise',
  route: 'routeText',
  vehicle_type: 'vehicleType.name',
  qty_required: 'qtyRequired',
  qty_confirmed: 'qtyConfirmed',
  loading_at: 'loadingAt',
  deadline_at: 'deadlineAt',
  vendor_rate_avg: 'avgVendorRate',
  margin: 'marginPaise',
  requirement: 'requirement.number',
  requirement_type: 'requirement.type',
  vendor: 'vendor.firm',
  vendor_rate: 'ratePaise',
  late: 'isLate',
  revision: 'revisionNo',
  received_at: 'receivedAt',
};

export const valueOf = (row: RegisterRow, key: string): unknown => {
  const path = PATHS[key] ?? key;
  return path
    .split('.')
    .reduce<unknown>(
      (o, p) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[p] : undefined),
      row,
    );
};

const dash = '\u2014';
const placementKey = (s: string) => s.toLowerCase();

export function Cell({
  name,
  col,
  type,
  row,
  t,
}: {
  name: RegisterName;
  col: string;
  type: ColType;
  row: RegisterRow;
  t: TFunction;
}): ReactNode {
  const v = valueOf(row, col);
  if (col === 'number') {
    const id = String(row['id'] ?? '');
    const to =
      name === 'placements' || name === 'failed-placements'
        ? `/placements/${id}`
        : `/enquiries/${id}`;
    return <Link to={to}>{String(v ?? dash)}</Link>;
  }
  if (col === 'requirement') {
    const r = row['requirement'] as { kind?: string; id?: string; number?: string } | null;
    if (!r?.id) return dash;
    return (
      <Link to={r.kind === 'PLACEMENT' ? `/placements/${r.id}` : `/enquiries/${r.id}`}>
        {r.number}
      </Link>
    );
  }
  if (v === null || v === undefined || v === '') return dash;
  if (col === 'status') {
    const s = String(v);
    if (name === 'quotes') return <StatusChip entity="quote" status={s.toLowerCase() as never} />;
    if (name === 'placements' || name === 'failed-placements')
      return <StatusChip entity="placement" status={placementKey(s) as never} />;
    return <StatusChip entity="enquiry" status={enquiryStatusKey(s as EnquiryStatus) as never} />;
  }
  if (col === 'source') return <SourceTag source={String(v)} />;
  if (col === 'type' || col === 'requirement_type' || col === 'outcome')
    return (
      <Tag style={{ marginInlineEnd: 0 }}>
        {t(`registers.enum.${String(v)}`, { defaultValue: String(v) })}
      </Tag>
    );
  switch (type) {
    case 'money':
      return fullInr(Number(v));
    case 'int':
      return formatIndianNumber(Number(v));
    case 'datetime':
      return formatDateTime(String(v));
    case 'bool': {
      const yes = v === true;
      return yes ? (
        <span style={{ color: statusColours.amber.text }}>
          <CheckCircleFilled style={{ color: statusColours.amber.solid }} /> {t('registers.yes')}
        </span>
      ) : (
        <span>
          <MinusCircleOutlined /> {t('registers.no')}
        </span>
      );
    }
    default:
      return String(v);
  }
}
