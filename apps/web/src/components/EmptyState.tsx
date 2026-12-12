import { Button, Empty } from 'antd';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import truckOnRoad from '../assets/illustrations/truck-on-road.svg';

export interface EmptyStateProps {
  /** `filtered` shows the "no results" copy and a clear-filters action. */
  filtered?: boolean;
  title?: ReactNode;
  action?: ReactNode;
  onClearFilters?: () => void;
}

/** Nothing-yet / no-results state: one reason, one action (design 09 s1.1 #2-#3). */
export function EmptyState({ filtered = false, title, action, onClearFilters }: EmptyStateProps) {
  const { t } = useTranslation();
  const text = title ?? t(filtered ? 'state.empty.no_results' : 'state.empty.generic');
  return (
    <Empty
      image={filtered ? Empty.PRESENTED_IMAGE_SIMPLE : truckOnRoad}
      styles={filtered ? undefined : { image: { height: 96 } }}
      description={text}
    >
      {action ??
        (filtered && onClearFilters ? (
          <Button onClick={onClearFilters}>{t('state.empty.clear_filters')}</Button>
        ) : null)}
    </Empty>
  );
}
