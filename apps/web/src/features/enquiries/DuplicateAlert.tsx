import { Alert, Space } from 'antd';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { DuplicateHit } from './api';
import { EnquiryStatus } from './shared';

/** Warns about open enquiries that look like the one being entered. */
export function DuplicateAlert({ matches }: { matches: DuplicateHit[] | undefined }) {
  const { t } = useTranslation();
  if (!matches || matches.length === 0) return null;
  return (
    <Alert
      type="warning"
      showIcon
      style={{ margin: '8px 0' }}
      message={t('enq.duplicate.title')}
      description={
        <Space direction="vertical" size={2}>
          {t('enq.duplicate.body')}
          {matches.map((d) => (
            <Link key={d.id} to={`/enquiries/${d.id}`} target="_blank" rel="noreferrer">
              {d.number} ·{' '}
              <EnquiryStatus
                e={{
                  status: d.status,
                  flags: { rateNotUpdated: false, rateSentLate: false },
                }}
              />
            </Link>
          ))}
        </Space>
      }
    />
  );
}
