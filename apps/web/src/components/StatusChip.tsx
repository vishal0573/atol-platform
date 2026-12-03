import { Tag } from 'antd';
import { useTranslation } from 'react-i18next';
import { STATUS_MAP, statusColours, type StatusColour, type StatusEntity } from '@/theme';
import { STATUS_ICONS } from '@/theme/statusIcons';

export interface StatusChipProps<E extends StatusEntity = StatusEntity> {
  entity: E;
  status: keyof (typeof STATUS_MAP)[E] & string;
  /** `solid` is used for blacklisted / escalated / selected emphasis (design 03 s2.1). */
  variant?: 'badge' | 'solid';
}

/**
 * Status pill: tint background, 1 px solid border, solid icon, dark label (design 03 s2.1).
 * Colour, icon and label always come from the master status table, never colour alone.
 */
export function StatusChip<E extends StatusEntity>({
  entity,
  status,
  variant = 'badge',
}: StatusChipProps<E>) {
  const { t } = useTranslation();
  const def = (STATUS_MAP[entity] as Record<string, { colour: StatusColour; icon: string }>)[
    status
  ];
  const label = t(`status.${entity}.${status}`);
  if (!def) return <Tag>{label}</Tag>;
  const c = statusColours[def.colour];
  const Icon = STATUS_ICONS[def.icon];
  const solid = variant === 'solid';
  return (
    <Tag
      data-testid="status-chip"
      data-status-colour={def.colour}
      icon={
        Icon ? (
          <span style={{ color: solid ? c.onSolid : c.solid }}>
            <Icon />
          </span>
        ) : undefined
      }
      style={{
        background: solid ? c.solid : c.tint,
        borderColor: c.solid,
        color: solid ? c.onSolid : c.text,
        borderRadius: 999,
        fontWeight: 500,
        marginInlineEnd: 0,
        whiteSpace: 'normal',
      }}
    >
      {label}
    </Tag>
  );
}
