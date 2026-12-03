import { PageContainer } from '@ant-design/pro-components';
import { useTranslation } from 'react-i18next';
import { BriefingCard } from './BriefingCard';

/** Full daily briefing (the notification deep link opens here). */
export default function BriefingPage() {
  const { t } = useTranslation();
  return (
    <PageContainer title={t('ai.briefing.title')}>
      <BriefingCard />
    </PageContainer>
  );
}
