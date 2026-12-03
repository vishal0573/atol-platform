import { ArrowRightOutlined } from '@ant-design/icons';
import { Alert, Table, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { useBp } from '@/hooks/useBp';
import { LockBadge } from '../supply/ui';
import { formatValue, type AuditEntry } from './api';

/** Old -> new value of every changed field. Confidential fields the viewer may not see show a lock badge, never the value. */
export function DiffView({ entry }: { entry: AuditEntry }) {
  const { t } = useTranslation();
  const bp = useBp();
  const yes = t('audit.value.yes');
  const no = t('audit.value.no');
  if (entry.diff.length === 0) return <Alert type="info" showIcon message={t('audit.diff.none')} />;

  const cell = (d: AuditEntry['diff'][number], side: 'before' | 'after') =>
    d.masked ? (
      <LockBadge label={t('audit.diff.restricted')} />
    ) : (
      <Typography.Text style={{ overflowWrap: 'anywhere' }}>
        {formatValue(d[side], yes, no) || t('common.dash')}
      </Typography.Text>
    );

  if (bp === 'xs')
    return (
      <div role="list" aria-label={t('audit.diff.title')}>
        {entry.diff.map((d) => (
          <div key={d.field} role="listitem" style={{ marginBottom: 8 }}>
            <Typography.Text strong>{d.field}</Typography.Text>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              {cell(d, 'before')}
              <ArrowRightOutlined aria-label={t('audit.diff.to')} />
              {cell(d, 'after')}
            </div>
          </div>
        ))}
      </div>
    );

  return (
    <Table
      size="small"
      pagination={false}
      rowKey="field"
      aria-label={t('audit.diff.title')}
      dataSource={entry.diff}
      columns={[
        { key: 'f', title: t('audit.diff.field'), dataIndex: 'field', width: 220 },
        { key: 'b', title: t('audit.diff.old'), render: (_v, d) => cell(d, 'before') },
        { key: 'a', title: t('audit.diff.new'), render: (_v, d) => cell(d, 'after') },
      ]}
    />
  );
}
