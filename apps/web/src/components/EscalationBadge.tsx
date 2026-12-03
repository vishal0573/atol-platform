import { Tag } from 'antd';
import { useTranslation } from 'react-i18next';
import { STATUS_MAP, escalationLevels, statusColours, type EscalationLevel } from '@/theme';
import { STATUS_ICONS } from '@/theme/statusIcons';

export interface EscalationBadgeProps {
  level: EscalationLevel;
  /** Hide the long label (table cells); the L-number and icon stay. */
  compact?: boolean;
}

/**
 * Escalation L0-L4: number inside the badge, heavier border per level, solid fill at L4
 * (design 03 s2.1 rule 3), so the level is never conveyed by colour alone.
 */
export function EscalationBadge({ level, compact = false }: EscalationBadgeProps) {
  const { t } = useTranslation();
  const spec = escalationLevels[level];
  const c = statusColours[spec.colour];
  const key = `l${level}` as keyof typeof STATUS_MAP.escalation_level;
  const Icon = STATUS_ICONS[STATUS_MAP.escalation_level[key].icon];
  const label = t(`status.escalation_level.${key}`);
  return (
    <Tag
      data-testid="escalation-badge"
      data-level={level}
      aria-label={label}
      title={label}
      icon={
        Icon ? (
          <span style={{ color: spec.solidFill ? c.onSolid : c.solid }}>
            <Icon />
          </span>
        ) : undefined
      }
      style={{
        background: spec.solidFill ? c.solid : c.tint,
        color: spec.solidFill ? c.onSolid : c.text,
        border: `${spec.borderWidth}px solid ${c.solid}`,
        borderRadius: 999,
        fontWeight: 700,
        marginInlineEnd: 0,
      }}
    >
      L{level}
      {!compact && <span style={{ fontWeight: 500, marginInlineStart: 6 }}>{label}</span>}
    </Tag>
  );
}
