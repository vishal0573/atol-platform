import { StarFilled, StarOutlined, WarningOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Card, DatePicker, Flex, Progress, Rate, Select, Statistic, Typography } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { ListToolbar } from '@/components/ListToolbar';
import { useBranches } from '@/features/supply/api';
import { formatDate } from '@/lib/dates';
import { useFeedback, type FeedbackRow } from './api';

/** W-FDB-01: client ratings after placements, with average and star split. Low ratings are marked in words. */
export default function FeedbackPage() {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const [maxRating, setMaxRating] = useState<number>();
  const [range, setRange] = useState<[Dayjs | null, Dayjs | null] | null>(null);
  const [branchId, setBranchId] = useState<string>();
  const branches = useBranches();
  const filters = {
    maxRating,
    branchId,
    from: range?.[0]?.format('YYYY-MM-DD'),
    to: range?.[1]?.format('YYYY-MM-DD'),
  };
  const q = useFeedback({ ...filters, page, pageSize: 25 });
  const isFiltered = !!maxRating || !!branchId || !!range?.[0];
  const reset = () => {
    setMaxRating(undefined);
    setBranchId(undefined);
    setRange(null);
    setPage(1);
  };
  const s = q.data?.summary;

  const columns: AdminColumn<FeedbackRow>[] = [
    {
      key: 'client',
      title: t('feedback.col.client'),
      card: 'title',
      render: (r) => r.client.name,
    },
    {
      key: 'rating',
      title: t('feedback.col.rating'),
      card: 'badge',
      render: (r) => (
        <span aria-label={t('feedback.stars', { n: r.rating })}>
          <Rate disabled value={r.rating} />
          {r.alertRaised && (
            <Typography.Text type="danger" style={{ marginInlineStart: 6 }}>
              <WarningOutlined /> {t('feedback.low')}
            </Typography.Text>
          )}
        </span>
      ),
    },
    {
      key: 'placement',
      title: t('feedback.col.placement'),
      render: (r) => <Link to={`/placements/${r.placement.id}`}>{r.placement.number}</Link>,
    },
    {
      key: 'comment',
      title: t('feedback.col.comment'),
      hideInCard: (r) => !r.comment,
      render: (r) => r.comment ?? '-',
    },
    {
      key: 'at',
      title: t('feedback.col.received'),
      priority: 2,
      render: (r) => formatDate(r.receivedAt),
    },
  ];

  return (
    <PageContainer title={t('feedback.title')}>
      <Flex gap={16} wrap style={{ marginBottom: 16 }}>
        <Card size="small" loading={q.isPending} style={{ minWidth: 160 }}>
          <Statistic
            title={t('feedback.average')}
            value={s?.average ?? '-'}
            suffix={s?.average != null ? <StarFilled aria-hidden /> : undefined}
          />
          <Typography.Text type="secondary">
            {t('feedback.count', { count: s?.count ?? 0 })}
          </Typography.Text>
        </Card>
        <Card size="small" loading={q.isPending} style={{ flex: '1 1 260px' }}>
          {[5, 4, 3, 2, 1].map((n) => {
            const c = s?.byRating?.[String(n)] ?? 0;
            const pct = s && s.count > 0 ? Math.round((c / s.count) * 100) : 0;
            return (
              <Flex key={n} align="center" gap={8}>
                <span style={{ width: 44 }}>
                  {n} <StarOutlined aria-hidden />
                </span>
                <Progress
                  percent={pct}
                  showInfo={false}
                  style={{ flex: 1, margin: 0 }}
                  aria-label={t('feedback.split', { n, c })}
                />
                <span style={{ width: 28, textAlign: 'end' }}>{c}</span>
              </Flex>
            );
          })}
        </Card>
      </Flex>
      <ListToolbar>
        <Select
          allowClear
          style={{ minWidth: 180 }}
          placeholder={t('feedback.filter.max')}
          aria-label={t('feedback.filter.max')}
          value={maxRating}
          onChange={(v) => {
            setMaxRating(v);
            setPage(1);
          }}
          options={[1, 2, 3, 4].map((n) => ({ value: n, label: t('feedback.filter.upto', { n }) }))}
        />
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          style={{ minWidth: 180 }}
          placeholder={t('feedback.filter.branch')}
          aria-label={t('feedback.filter.branch')}
          value={branchId}
          onChange={(v) => {
            setBranchId(v);
            setPage(1);
          }}
          options={(branches.data?.data ?? []).map((b) => ({ value: b.id, label: b.name }))}
        />
        <DatePicker.RangePicker
          value={range as [Dayjs, Dayjs] | null}
          onChange={(v) => {
            setRange(v);
            setPage(1);
          }}
          disabledDate={(d) => d.isAfter(dayjs())}
          aria-label={t('feedback.filter.dates')}
        />
      </ListToolbar>
      <AdminTable<FeedbackRow>
        ariaLabel={t('feedback.title')}
        query={q}
        columns={columns}
        rowKey={(r) => r.id}
        page={page}
        pageSize={25}
        onPageChange={(p) => setPage(p)}
        empty={{
          filtered: isFiltered,
          onClearFilters: reset,
          title: isFiltered ? undefined : t('feedback.empty'),
        }}
      />
    </PageContainer>
  );
}
