import { Alert, Space, Tag, Typography } from 'antd';
import { useTranslation } from 'react-i18next';

export interface DiffEntry {
  field: string;
  before?: unknown;
  after?: unknown;
}

const show = (v: unknown, empty: string): string =>
  v === undefined || v === null || v === ''
    ? empty
    : typeof v === 'object'
      ? JSON.stringify(v)
      : String(v);

/** What an administrative change would do: codes added / removed, or the old and new value of each setting. */
export function ChangeDiff({
  detail: d,
}: {
  detail?: { kind?: string; diff?: DiffEntry[]; stale?: string };
}) {
  const { t } = useTranslation();
  const empty = t('approvals.change.empty_value');
  return (
    <Space direction="vertical" size={4} style={{ maxWidth: 520 }}>
      <Typography.Text>
        {t(`approvals.change.kind.${d?.kind ?? ''}`, { defaultValue: d?.kind ?? '' })}
      </Typography.Text>
      {d?.stale && (
        <Alert
          type="warning"
          showIcon
          message={t(`approvals.change.stale.${d.stale}`, {
            defaultValue: t('approvals.change.stale.INVALID'),
          })}
        />
      )}
      {(d?.diff ?? []).map((e) =>
        e.field === 'added' || e.field === 'removed' ? (
          <Space key={e.field} size={4} wrap>
            <Typography.Text type="secondary">{t(`approvals.change.${e.field}`)}:</Typography.Text>
            {((e.field === 'added' ? e.after : e.before) as string[]).map((c) => (
              <Tag key={c} color={e.field === 'added' ? 'green' : 'red'}>
                {c}
              </Tag>
            ))}
          </Space>
        ) : (
          <Typography.Text key={e.field} style={{ overflowWrap: 'anywhere' }}>
            <code>{e.field}</code>: {show(e.before, empty)} {'->'}{' '}
            <strong>{show(e.after, empty)}</strong>
          </Typography.Text>
        ),
      )}
    </Space>
  );
}
