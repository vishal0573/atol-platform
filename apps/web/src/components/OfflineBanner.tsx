import { WifiOutlined } from '@ant-design/icons';
import { Alert } from 'antd';
import { useTranslation } from 'react-i18next';
import { useOnline } from '@/hooks/useOnline';

export interface OfflineBannerProps {
  /** Force visible (showcase and tests). */
  forceOffline?: boolean;
  /** Time of the last successful load, shown as "Last updated". */
  lastUpdated?: string;
}

/** Shown while the browser is offline; cached data stays on screen (design 09 s1.1 #5). */
export function OfflineBanner({ forceOffline = false, lastUpdated }: OfflineBannerProps) {
  const { t } = useTranslation();
  const online = useOnline();
  if (online && !forceOffline) return null;
  return (
    <Alert
      banner
      type="warning"
      role="alert"
      showIcon
      icon={<WifiOutlined />}
      message={t('state.offline.banner')}
      description={lastUpdated ? t('state.offline.last_updated', { time: lastUpdated }) : undefined}
    />
  );
}
