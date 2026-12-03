import { Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { formatInr } from '@atol/shared';

export interface RateCellProps {
  /** Amount in integer paise. null/undefined = not available (server removed a confidential field). */
  paise: number | null | undefined;
  showPaise?: boolean;
  strong?: boolean;
  /** Tabular numerals for aligned columns; off for large standalone figures (tiles). */
  tabular?: boolean;
}

/** Money cell: INR with Indian digit grouping (₹1,25,000), tabular numerals. */
export function RateCell({
  paise,
  showPaise = false,
  strong = false,
  tabular = true,
}: RateCellProps) {
  const { t } = useTranslation();
  if (paise === null || paise === undefined) {
    return <Typography.Text type="secondary">{t('common.dash')}</Typography.Text>;
  }
  return (
    <Typography.Text
      strong={strong}
      style={tabular ? { fontVariantNumeric: 'tabular-nums' } : undefined}
    >
      {formatInr(paise, { showPaise })}
    </Typography.Text>
  );
}
