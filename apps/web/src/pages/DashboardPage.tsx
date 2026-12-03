import { AlertOutlined, FileSearchOutlined, TruckOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Alert, Card, Col, Row, Statistic, Tag } from 'antd';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { formatIndianNumber, formatInr } from '@atol/shared';
import { brand } from '@/theme';

interface Kpi {
  key: string;
  icon: ReactNode;
  value: ReactNode;
}

// DEMO numbers only: layout placeholder until M3/M4 modules provide data.
const KPIS: Kpi[] = [
  { key: 'open_enquiries', icon: <FileSearchOutlined />, value: formatIndianNumber(128) },
  { key: 'placements_active', icon: <TruckOutlined />, value: formatIndianNumber(57) },
  { key: 'escalations_open', icon: <AlertOutlined />, value: formatIndianNumber(9) },
];

export default function DashboardPage() {
  const { t } = useTranslation();
  return (
    <PageContainer title={t('dashboard.title')} subTitle={t('dashboard.subtitle')}>
      <Alert type="info" showIcon message={t('dashboard.demo_note')} style={{ marginBottom: 16 }} />
      <Row gutter={[16, 16]}>
        {KPIS.map((k) => (
          <Col key={k.key} xs={24} sm={12} md={6}>
            <Card
              style={{ borderInlineStart: `4px solid ${brand.blue}` }}
              data-testid={`kpi-${k.key}`}
            >
              <Statistic
                valueStyle={{ fontWeight: 600 }}
                title={
                  <>
                    <span style={{ color: brand.navy, marginInlineEnd: 8 }}>{k.icon}</span>
                    {t(`dashboard.kpi.${k.key}`)}
                  </>
                }
                value={k.value as string}
              />
              <Tag style={{ marginTop: 8 }}>{t('common.demo')}</Tag>
            </Card>
          </Col>
        ))}
        <Col xs={24} sm={12} md={6}>
          <Card style={{ borderInlineStart: `4px solid ${brand.blue}` }} data-testid="kpi-avg_rate">
            <Statistic
              valueStyle={{ fontWeight: 600 }}
              title={t('dashboard.kpi.avg_rate')}
              value={formatInr(2350000)}
            />
            <Tag style={{ marginTop: 8 }}>{t('common.demo')}</Tag>
          </Card>
        </Col>
      </Row>
    </PageContainer>
  );
}
