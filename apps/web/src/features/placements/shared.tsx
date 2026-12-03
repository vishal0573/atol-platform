import { Space } from 'antd';
import { StatusChip } from '@/components/StatusChip';
import { placementStatusKey, type Placement } from './api';

/** Placement status chip, plus the red "overdue" chip when the deadline was missed. */
export function PlacementStatusChip({ p }: { p: Pick<Placement, 'status' | 'overdue'> }) {
  return (
    <Space size={4} wrap>
      <StatusChip entity="placement" status={placementStatusKey(p.status) as 'posted'} />
      {p.overdue && <StatusChip entity="placement" status="overdue" />}
    </Space>
  );
}
