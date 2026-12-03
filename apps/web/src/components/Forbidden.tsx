import { Button, Result } from 'antd';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

/** 403: explains who to ask, never leaks data (design 09 s1.1 #7). */
export function Forbidden() {
  const { t } = useTranslation();
  return (
    <Result
      status="403"
      title={t('state.permission.title')}
      subTitle={t('state.permission.denied')}
      extra={
        <Link to="/">
          <Button type="primary">{t('common.button.back_home')}</Button>
        </Link>
      }
    />
  );
}
