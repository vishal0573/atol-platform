import { Card, Col, Row, Skeleton } from 'antd';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

export interface PageSkeletonProps {
  variant?: 'list' | 'detail' | 'dashboard';
  /** Delay before showing, to avoid a flash on fast loads (design 09 s2.1: 300 ms). */
  delay?: number;
  rows?: number;
}

/** Skeleton shaped like the real content. */
export function PageSkeleton({ variant = 'list', delay = 0, rows = 6 }: PageSkeletonProps) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(delay === 0);
  useEffect(() => {
    if (delay === 0) return;
    const id = setTimeout(() => setVisible(true), delay);
    return () => clearTimeout(id);
  }, [delay]);
  if (!visible) return null;

  return (
    <div role="status" aria-busy="true" aria-label={t('state.loading')} data-testid="page-skeleton">
      {variant === 'dashboard' && (
        <Row gutter={[16, 16]}>
          {[0, 1, 2, 3].map((i) => (
            <Col key={i} xs={24} sm={12} lg={6}>
              <Card>
                <Skeleton active paragraph={{ rows: 1 }} title={{ width: '50%' }} />
              </Card>
            </Col>
          ))}
        </Row>
      )}
      {variant === 'detail' && (
        <Card>
          <Skeleton active avatar paragraph={{ rows }} />
        </Card>
      )}
      {variant === 'list' && (
        <Card>
          {Array.from({ length: rows }, (_, i) => (
            <Skeleton key={i} active title={false} paragraph={{ rows: 1, width: '100%' }} />
          ))}
        </Card>
      )}
    </div>
  );
}
