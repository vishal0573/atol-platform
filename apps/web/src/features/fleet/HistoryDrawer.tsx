import { useQuery } from '@tanstack/react-query';
import { Drawer, Flex, Timeline, Typography } from 'antd';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/axios';
import { QueryState } from '@/components/QueryState';
import { useBp } from '@/hooks/useBp';
import { formatDate, formatDateTime } from '@/lib/dates';
import { supplyKey } from '../supply/api';
import { FleetStatusChip } from '../supply/ui';
import type { FleetLogWindow } from './api';

export function windowText(w: { fromAt: string; toAt: string | null }, t: TFunction) {
  return w.toAt
    ? t('fleet.window.range', { from: formatDate(w.fromAt), to: formatDate(w.toAt) })
    : t('fleet.window.open', { from: formatDate(w.fromAt) });
}

/** Availability history of one own-fleet vehicle (latest window first). */
export function HistoryDrawer({
  vehicle,
  onClose,
}: {
  vehicle: { id: string; regNo: string } | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const bp = useBp();
  const query = useQuery({
    queryKey: supplyKey('fleet-history', vehicle?.id),
    queryFn: async () =>
      (await api.get<{ data: FleetLogWindow[] }>(`/fleet/own/${vehicle?.id}/history`)).data,
    enabled: !!vehicle,
  });
  return (
    <Drawer
      open={!!vehicle}
      onClose={onClose}
      title={t('fleet.history.title', { reg: vehicle?.regNo })}
      width={bp === 'xs' || bp === 'sm' ? '100%' : 480}
      destroyOnHidden
    >
      <QueryState
        query={query}
        isEmpty={(d) => d.data.length === 0}
        empty={{ title: t('fleet.history.empty') }}
      >
        {(d) => (
          <Timeline
            items={d.data.map((w) => ({
              key: w.id,
              children: (
                <Flex vertical gap={4}>
                  <FleetStatusChip status={w.status} />
                  <Typography.Text>{windowText(w, t)}</Typography.Text>
                  <Typography.Text type="secondary">
                    {t('fleet.history.recorded', { when: formatDateTime(w.createdAt) })}
                  </Typography.Text>
                </Flex>
              ),
            }))}
          />
        )}
      </QueryState>
    </Drawer>
  );
}
