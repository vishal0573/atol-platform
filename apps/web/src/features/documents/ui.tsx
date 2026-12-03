import { ClockCircleOutlined, WarningOutlined } from '@ant-design/icons';
import { Tag } from 'antd';
import { useTranslation } from 'react-i18next';
import { daysToExpiry } from './api';

/** Expiry state with icon and words (never colour alone): expired, expiring within 30 days, or nothing. */
export function ExpiryTag({
  expiresOn,
  soonDays = 30,
}: {
  expiresOn: string | null;
  soonDays?: number;
}) {
  const { t } = useTranslation();
  const d = daysToExpiry(expiresOn);
  if (d === null) return null;
  if (d < 0)
    return (
      <Tag color="error" icon={<WarningOutlined />}>
        {t('documents.expired')}
      </Tag>
    );
  if (d <= soonDays)
    return (
      <Tag color="warning" icon={<ClockCircleOutlined />}>
        {t('documents.expiring', { count: d })}
      </Tag>
    );
  return null;
}
