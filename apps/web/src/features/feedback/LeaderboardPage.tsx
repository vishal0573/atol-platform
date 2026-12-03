import { TrophyOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Alert, DatePicker, Flex, Typography } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { formatMonthYear, formatDateTime } from '@/lib/dates';
import { useLeaderboard, type LeaderRow } from './api';

/** W-BRK-08: monthly top-10 vendor ranking by response, price and reliability. No rates are shown. */
export default function LeaderboardPage() {
  const { t } = useTranslation();
  const [month, setMonth] = useState<Dayjs | null>(null);
  const q = useLeaderboard(month?.format('YYYY-MM'));
  const num = (v: number | null) => (v === null ? '-' : Math.round(v));

  const columns: AdminColumn<LeaderRow>[] = [
    {
      key: 'rank',
      title: t('leaderboard.col.rank'),
      width: 80,
      render: (r) => (
        <strong>
          {r.rank !== null && r.rank <= 3 && (
            <TrophyOutlined aria-hidden style={{ marginInlineEnd: 4 }} />
          )}
          #{r.rank ?? '-'}
        </strong>
      ),
    },
    {
      key: 'firm',
      title: t('leaderboard.col.vendor'),
      card: 'title',
      render: (r) => <Link to={`/brokers/vendors/${r.vendorId}`}>{r.firm ?? '-'}</Link>,
    },
    { key: 'score', title: t('leaderboard.col.score'), card: 'badge', render: (r) => num(r.score) },
    {
      key: 'resp',
      title: t('leaderboard.col.response'),
      priority: 2,
      render: (r) => num(r.components.response),
    },
    {
      key: 'price',
      title: t('leaderboard.col.price'),
      priority: 2,
      render: (r) => num(r.components.price),
    },
    {
      key: 'rel',
      title: t('leaderboard.col.reliability'),
      priority: 2,
      render: (r) => num(r.components.reliability),
    },
    { key: 'trips', title: t('leaderboard.col.trips'), priority: 2, render: (r) => r.trips },
  ];

  return (
    <PageContainer title={t('leaderboard.title')}>
      <Flex gap={12} wrap align="center" style={{ marginBottom: 16 }}>
        <DatePicker
          picker="month"
          allowClear
          value={month}
          onChange={setMonth}
          disabledDate={(d) => d.isAfter(dayjs())}
          placeholder={t('leaderboard.last_month')}
          aria-label={t('leaderboard.month')}
        />
        {q.data && (
          <Typography.Text type="secondary">
            {formatMonthYear(q.data.month)}
            {q.data.asOf
              ? ` · ${t('leaderboard.as_of', { when: formatDateTime(q.data.asOf) })}`
              : ''}
          </Typography.Text>
        )}
      </Flex>
      {q.data && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message={t('leaderboard.rules', { min: q.data.minTrips })}
          description={
            q.data.notRankedCount > 0
              ? t('leaderboard.not_ranked', { count: q.data.notRankedCount })
              : undefined
          }
        />
      )}
      <AdminTable<LeaderRow>
        ariaLabel={t('leaderboard.title')}
        query={{ ...q, data: q.data ? { data: q.data.top } : undefined }}
        columns={columns}
        rowKey={(r) => r.vendorId}
        empty={{ title: t('leaderboard.empty') }}
      />
    </PageContainer>
  );
}
