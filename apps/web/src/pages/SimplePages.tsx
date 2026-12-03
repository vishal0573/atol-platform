import { PageContainer } from '@ant-design/pro-components';
import { Button, Result } from 'antd';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Forbidden } from '@/components/Forbidden';
import { EmptyState } from '@/components/EmptyState';

export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <Result
      status="404"
      title={t('state.not_found.title')}
      subTitle={t('state.not_found.body')}
      extra={
        <Link to="/">
          <Button type="primary">{t('common.button.back_home')}</Button>
        </Link>
      }
    />
  );
}

export function ForbiddenPage() {
  return <Forbidden />;
}

/** Placeholder for sections delivered by later sprints. */
export function ComingSoonPage({ titleKey }: { titleKey: string }) {
  const { t } = useTranslation();
  const section = t(titleKey);
  return (
    <PageContainer title={section}>
      <EmptyState
        title={`${t('nav.coming_soon.title')}. ${t('nav.coming_soon.body', { section })}`}
      />
    </PageContainer>
  );
}
