import { useQuery } from '@tanstack/react-query';
import { Button, Card, Flex, Table, Tag, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { QueryState } from '@/components/QueryState';
import { demandKeys } from '@/features/enquiries/api';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { usePermission } from '@/hooks/usePermission';
import { formatDateTime } from '@/lib/dates';
import type { Placement } from './api';
import { AddLineDialog, type AddLinePrefill } from './AllocationDialogs';

interface ReturnVehicle {
  vehicleId: string;
  vehicleNumber: string;
  vehicleType: { id: string; name: string };
  vendor: { id: string; name: string; type: 'OWNER' | 'BROKER' | 'BROKER_OWNER' } | null;
  /** `null` when the trip belongs to a branch outside the user's scope. */
  sourcePlacementNumber: string | null;
  route: { from: { id: string; name: string }; to: { id: string; name: string } };
  expectedArrival: string;
  sameVehicleType: boolean;
}

const CLOSED = ['DRAFT', 'COMPLETED', 'FAILED', 'CANCELLED'];

/** Running vehicles that reach this placement's origin around its loading date, ready to be used for the load. */
export function ReturnLoadVehiclesCard({ p, refetch }: { p: Placement; refetch: () => void }) {
  const { t } = useTranslation();
  const canAllocate = usePermission('placements.allocate');
  const canOwnFleet = usePermission('placements.own_fleet');
  const [pick, setPick] = useState<ReturnVehicle | null>(null);
  const visible = canAllocate && !CLOSED.includes(p.status);
  const query = useQuery({
    queryKey: [...demandKeys.placements, 'return-vehicles', p.id],
    enabled: visible,
    queryFn: async () =>
      (await api.get<{ data: ReturnVehicle[] }>(`/placements/${p.id}/return-vehicles`)).data
        ?.data ?? [],
  });
  const call = useIdempotentMutation<object, Placement>({
    mutationFn: async (body, config) =>
      (await api.post<Placement>(`/placements/${p.id}/allocations`, body, config)).data,
    invalidate: [demandKeys.placements as unknown as string[]],
  });
  if (!visible) return null;

  const prefill: AddLinePrefill | undefined = pick
    ? pick.vendor
      ? {
          source: pick.vendor.type,
          vendorId: pick.vendor.id,
          vendorLabel: pick.vendor.name,
          vehicleRegNo: pick.vehicleNumber,
        }
      : { source: 'OWN_FLEET', vehicleId: pick.vehicleId }
    : undefined;

  return (
    <Card
      size="small"
      title={t('plc.return.title')}
      style={{ marginBottom: 16 }}
      aria-label={t('plc.return.title')}
    >
      <Typography.Paragraph type="secondary">
        {t('plc.return.intro', { place: p.route.origin.name })}
      </Typography.Paragraph>
      <QueryState query={query} empty={{ title: t('plc.return.empty') }} skeleton={{ rows: 3 }}>
        {(rows) => (
          <Table<ReturnVehicle>
            size="small"
            rowKey="vehicleId"
            pagination={false}
            dataSource={rows}
            scroll={{ x: 'max-content' }}
            columns={[
              {
                title: t('plc.return.vehicle'),
                render: (_, r) => (
                  <Flex vertical gap={2}>
                    <Typography.Text strong>{r.vehicleNumber}</Typography.Text>
                    <span>
                      {r.vehicleType.name}{' '}
                      {r.sameVehicleType && <Tag color="green">{t('plc.return.same_type')}</Tag>}
                    </span>
                  </Flex>
                ),
              },
              {
                title: t('plc.return.vendor'),
                render: (_, r) => r.vendor?.name ?? t('plc.return.own_fleet'),
              },
              {
                title: t('plc.return.from_trip'),
                render: (_, r) => (
                  <Flex vertical gap={2}>
                    <span>{r.sourcePlacementNumber ?? t('plc.return.other_branch')}</span>
                    <Typography.Text type="secondary">
                      {r.route.from.name} → {r.route.to.name}
                    </Typography.Text>
                  </Flex>
                ),
              },
              {
                title: t('plc.return.arrival'),
                render: (_, r) => formatDateTime(r.expectedArrival),
              },
              {
                title: '',
                render: (_, r) => (
                  <Button
                    size="small"
                    type="primary"
                    disabled={!r.vendor && !canOwnFleet}
                    onClick={() => setPick(r)}
                  >
                    {t('plc.return.use')}
                  </Button>
                ),
              },
            ]}
          />
        )}
      </QueryState>
      <AddLineDialog
        open={pick !== null}
        p={p}
        canOwnFleet={canOwnFleet}
        canRate={canAllocate}
        prefill={prefill}
        onClose={() => setPick(null)}
        onConflict={() => {
          setPick(null);
          refetch();
        }}
        run={async (body) => {
          await call.mutateAsync(body);
          notify.success(t('plc.msg.line_added'));
          void query.refetch();
        }}
      />
    </Card>
  );
}
