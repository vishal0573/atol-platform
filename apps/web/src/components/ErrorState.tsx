import { Button, Result } from 'antd';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';

export interface ErrorStateProps {
  error?: unknown;
  onRetry?: () => void;
  retrying?: boolean;
}

/** Load failure with message, request id (for support) and Retry (design 09 s1.1 #4). */
export function ErrorState({ error, onRetry, retrying = false }: ErrorStateProps) {
  const { t } = useTranslation();
  const err = error ? toAppError(error) : null;
  return (
    <Result
      status="error"
      title={t('state.error.generic')}
      subTitle={
        err ? (
          <>
            {errorMessage(err)}
            {err.requestId && <div>{t('state.error.request_id', { id: err.requestId })}</div>}
          </>
        ) : undefined
      }
      extra={
        onRetry ? (
          <Button type="primary" onClick={onRetry} loading={retrying}>
            {t('state.error.retry')}
          </Button>
        ) : undefined
      }
    />
  );
}
