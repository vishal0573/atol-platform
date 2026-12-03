import { CarOutlined, SwapOutlined, TeamOutlined, UserOutlined } from '@ant-design/icons';
import { Tag } from 'antd';
import { useTranslation } from 'react-i18next';
import { vehicleSourceColours } from '@/theme';

const MAP = {
  OWN_FLEET: { key: 'own_fleet', icon: <CarOutlined /> },
  OWNER: { key: 'lorry_owner', icon: <UserOutlined /> },
  BROKER: { key: 'broker', icon: <TeamOutlined /> },
  BROKER_CUM_OWNER: { key: 'broker_owner', icon: <SwapOutlined /> },
  BROKER_OWNER: { key: 'broker_owner', icon: <SwapOutlined /> },
} as const;

/** Vehicle source chip with the fixed source colours of the design system (icon + colour + text). */
export function SourceTag({ source }: { source: string }) {
  const { t } = useTranslation();
  const def = (
    MAP as Record<string, { key: keyof typeof vehicleSourceColours; icon: JSX.Element }>
  )[source];
  const label = t(`enq.source.${source}`, { defaultValue: source });
  if (!def) return <Tag>{label}</Tag>;
  const c = vehicleSourceColours[def.key];
  return (
    <Tag
      icon={def.icon}
      style={{ background: c.tint, borderColor: c.solid, color: c.text, marginInlineEnd: 0 }}
    >
      {label}
    </Tag>
  );
}
