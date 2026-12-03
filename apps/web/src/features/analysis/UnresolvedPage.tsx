import { PageContainer } from '@ant-design/pro-components';
import { Alert, Flex, Table } from 'antd';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { QueryState } from '@/components/QueryState';
import { useUnresolved, type UnresolvedResponse } from './api';

/** ATOL-633: rows of a historical rate import whose route, vehicle type, branch or vendor did not resolve. */
export default function UnresolvedPage() {
  const { t } = useTranslation();
  const { batchId = '' } = useParams();
  const q = useUnresolved(batchId);
  return (
    <PageContainer title={t('analysis.unresolved.title')} content={t('analysis.unresolved.intro')}>
      <QueryState
        query={q}
        skeleton={{ variant: 'list' }}
        isEmpty={(d) => d.rows.length === 0}
        empty={{ title: t('analysis.unresolved.none') }}
      >
        {(d: UnresolvedResponse) => (
          <Flex vertical gap={16}>
            <Alert
              type="warning"
              showIcon
              message={t('analysis.unresolved.summary', {
                n: d.unresolvedRows,
                total: d.totalRows,
              })}
            />
            <Table
              size="small"
              pagination={false}
              rowKey={(r) => `${r.code}|${r.value ?? ''}`}
              dataSource={d.grouped}
              scroll={{ x: 'max-content' }}
              columns={[
                {
                  title: t('analysis.unresolved.reason'),
                  render: (_v, r) =>
                    t(`analysis.unresolved.code.${r.code}`, { defaultValue: r.code }),
                },
                { title: t('analysis.unresolved.value'), render: (_v, r) => r.value ?? '\u2014' },
                { title: t('analysis.unresolved.rows'), align: 'right', dataIndex: 'rows' },
              ]}
            />
            <Table
              size="small"
              rowKey={(r) => `${r.row}|${r.column ?? ''}|${r.code}`}
              dataSource={d.rows}
              scroll={{ x: 'max-content' }}
              pagination={{ pageSize: 25, hideOnSinglePage: true }}
              columns={[
                { title: t('analysis.unresolved.row'), dataIndex: 'row', align: 'right' },
                { title: t('analysis.unresolved.column'), render: (_v, r) => r.column ?? '\u2014' },
                {
                  title: t('analysis.unresolved.reason'),
                  render: (_v, r) =>
                    t(`analysis.unresolved.code.${r.code}`, { defaultValue: r.code }),
                },
                { title: t('analysis.unresolved.value'), render: (_v, r) => r.value ?? '\u2014' },
                {
                  title: t('analysis.unresolved.blocking'),
                  render: (_v, r) =>
                    t(r.blocking ? 'analysis.unresolved.error' : 'analysis.unresolved.warning'),
                },
              ]}
            />
          </Flex>
        )}
      </QueryState>
      <Link to="/reports/rate-analysis">{t('analysis.unresolved.back')}</Link>
    </PageContainer>
  );
}
