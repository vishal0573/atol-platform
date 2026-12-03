import { PageContainer } from '@ant-design/pro-components';
import { Tabs } from 'antd';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import DriversTab from './DriversTab';
import VehiclesTab from './VehiclesTab';
import VendorsTab from './VendorsTab';

const TABS = ['vendors', 'vehicles', 'drivers'] as const;
type Tab = (typeof TABS)[number];

/** Broker network: vendors (brokers, owners, broker-cum-owners), their vehicles and drivers (ATOL-305). */
export default function BrokersPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { tab } = useParams();
  const active: Tab = TABS.includes(tab as Tab) ? (tab as Tab) : 'vendors';
  return (
    <PageContainer title={t('supply.title')}>
      <Tabs
        activeKey={active}
        onChange={(k) => navigate(`/brokers/${k}`)}
        destroyOnHidden
        items={[
          { key: 'vendors', label: t('supply.nav.vendors'), children: <VendorsTab /> },
          { key: 'vehicles', label: t('supply.nav.vehicles'), children: <VehiclesTab /> },
          { key: 'drivers', label: t('supply.nav.drivers'), children: <DriversTab /> },
        ]}
      />
    </PageContainer>
  );
}
