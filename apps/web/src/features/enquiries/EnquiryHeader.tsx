import { Alert, Card, Descriptions, Flex, Space, Tag } from 'antd';
import dayjs from 'dayjs';
import { RateCell } from '@/components/RateCell';
import { useOptionLabel } from '@/hooks/useOptions';
import { formatDateTime } from '@/lib/dates';
import { formatMobile } from '@/lib/phone';
import { EnquiryActionBar } from './EnquiryActionBar';
import { reasonLabel } from './pickers';
import { EnquiryStatus, PriorityTag } from './shared';
import type { EnquiryDetailCtl } from './useEnquiryDetail';

/** Rate alerts plus the summary card (status, actions, key fields). */
export function EnquiryHeader({ c }: { c: EnquiryDetailCtl }) {
  const { e, t } = c;
  const typeLabel = useOptionLabel('ENQUIRY_TYPE');
  return (
    <>
      {e.flags.rateNotUpdated && (
        <Alert
          type="error"
          showIcon
          message={t('enq.detail.rate_not_updated')}
          description={
            e.rateDueAt
              ? t('enq.detail.rate_was_due', { at: formatDateTime(e.rateDueAt) })
              : undefined
          }
        />
      )}
      {e.flags.rateSentLate && !e.flags.rateNotUpdated && (
        <Alert type="warning" showIcon message={t('enq.detail.rate_sent_late')} />
      )}

      <Card size="small">
        <Flex justify="space-between" wrap gap={8} align="start">
          <Space wrap>
            <EnquiryStatus e={e} />
            <PriorityTag priority={e.priority} />
            <Tag>{typeLabel(e.type)}</Tag>
          </Space>
          <EnquiryActionBar c={c} />
        </Flex>
        <Descriptions
          size="small"
          style={{ marginTop: 12 }}
          column={{ xs: 1, md: 2, xl: 3 }}
          items={[
            { key: 'c', label: t('enq.field.client'), children: e.client.name },
            {
              key: 'ct',
              label: t('enq.field.contact'),
              children: e.clientContact
                ? `${e.clientContact.name}${e.clientContact.mobile ? ` (${formatMobile(e.clientContact.mobile)})` : ''}`
                : t('common.dash'),
            },
            { key: 'b', label: t('enq.field.branch'), children: e.branch.name },
            { key: 'o', label: t('enq.field.owner'), children: e.owner.name },
            { key: 'q', label: t('enq.field.vehicles'), children: `${e.totalQty}` },
            {
              key: 'dl',
              label: t('enq.field.quote_deadline'),
              children: e.quoteDeadlineAt ? formatDateTime(e.quoteDeadlineAt) : t('common.dash'),
            },
            ...(e.postedAt
              ? [
                  {
                    key: 'p',
                    label: t('enq.field.posted_at'),
                    children: formatDateTime(e.postedAt),
                  },
                ]
              : []),
            ...(e.scheduledFor
              ? [
                  {
                    key: 'sf',
                    label: t('enq.field.scheduled_for'),
                    children: formatDateTime(e.scheduledFor),
                  },
                ]
              : []),
            ...(e.rateSentAt
              ? [
                  {
                    key: 'rs',
                    label: t('enq.field.rate_sent_at'),
                    children: [
                      formatDateTime(e.rateSentAt),
                      e.rateSentBy?.name,
                      e.rateSentChannel &&
                        t(`enq.channel_sent.${e.rateSentChannel}`, {
                          defaultValue: e.rateSentChannel,
                        }),
                    ]
                      .filter(Boolean)
                      .join(' · '),
                  },
                ]
              : []),
            ...(e.type === 'CONTRACT'
              ? [
                  {
                    key: 'cm',
                    label: t('enq.field.months'),
                    children: e.contractMonths ?? t('common.dash'),
                  },
                  {
                    key: 'cq',
                    label: t('enq.field.monthly_qty'),
                    children: e.contractMonthlyQty ?? t('common.dash'),
                  },
                  ...(e.contractStartOn
                    ? [
                        {
                          key: 'cs',
                          label: t('enq.field.start_on'),
                          children: dayjs(e.contractStartOn).format('DD-MMM-YYYY'),
                        },
                      ]
                    : []),
                ]
              : []),
            // confidential: the server removes the field for roles without client_rate, so absent = not shown
            ...(e.clientRatePaise !== undefined
              ? [
                  {
                    key: 'cr',
                    label: t('enq.field.client_rate'),
                    children: <RateCell paise={e.clientRatePaise} strong />,
                  },
                ]
              : []),
            ...(e.reason
              ? [
                  {
                    key: 'rs2',
                    label: t('enq.field.reason'),
                    children: reasonLabel({ ...e.reason, type: '', code: '' }),
                  },
                ]
              : []),
            ...(e.remarks
              ? [
                  {
                    key: 'rm',
                    label: t('enq.field.remarks'),
                    span: 'filled' as const,
                    children: e.remarks,
                  },
                ]
              : []),
            ...(e.internalRemarks
              ? [
                  {
                    key: 'ir',
                    label: t('enq.field.internal_remarks'),
                    span: 'filled' as const,
                    children: e.internalRemarks,
                  },
                ]
              : []),
          ]}
        />
      </Card>
    </>
  );
}
