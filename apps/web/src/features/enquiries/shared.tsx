import { ClockCircleOutlined, FireOutlined, WarningOutlined } from '@ant-design/icons';
import { Tag } from 'antd';
import { useTranslation } from 'react-i18next';
import { useOptionLabel } from '@/hooks/useOptions';
import { statusColours, type StatusColour } from '@/theme';
import type { Enquiry, Priority } from './api';
import { enquiryStatusKey } from './api';
import { StatusChip } from '@/components/StatusChip';

function Pill({
  colour,
  icon,
  children,
}: {
  colour: StatusColour;
  icon: JSX.Element;
  children: string;
}) {
  const c = statusColours[colour];
  return (
    <Tag
      icon={icon}
      style={{
        background: c.tint,
        borderColor: c.solid,
        color: c.text,
        borderRadius: 999,
        marginInlineEnd: 0,
      }}
    >
      {children}
    </Tag>
  );
}

/** Priority is shown for urgent and critical only (icon + colour + text); normal stays quiet. */
export function PriorityTag({ priority }: { priority: Priority }) {
  const label = useOptionLabel('PRIORITY');
  if (priority === 'NORMAL') return null;
  return (
    <Pill
      colour={priority === 'CRITICAL' ? 'red' : 'orange'}
      icon={priority === 'CRITICAL' ? <WarningOutlined /> : <FireOutlined />}
    >
      {label(priority)}
    </Pill>
  );
}

/** Status chip from the master table plus the "rate sent late" flag. */
export function EnquiryStatus({ e }: { e: Pick<Enquiry, 'status' | 'flags'> }) {
  const { t } = useTranslation();
  return (
    <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 4 }}>
      <StatusChip entity="enquiry" status={enquiryStatusKey(e.status) as 'draft'} />
      {e.flags.rateSentLate && e.status !== 'RATE_NOT_UPDATED' && (
        <Pill colour="amber" icon={<ClockCircleOutlined />}>
          {t('enq.flag.rate_late')}
        </Pill>
      )}
    </span>
  );
}

/** "Mumbai -> Pune" for one line, "+2 more" when there are several. */
export function routeSummary(
  e: Pick<Enquiry, 'enquiryLines'>,
  more: (n: number) => string,
): string {
  const first = e.enquiryLines[0];
  if (!first) return '';
  const base = `${first.route.origin.name} → ${first.route.destination.name}`;
  return e.enquiryLines.length > 1 ? `${base} ${more(e.enquiryLines.length - 1)}` : base;
}

export const humanize = (s: string): string =>
  s
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/^./, (c) => c.toUpperCase());
