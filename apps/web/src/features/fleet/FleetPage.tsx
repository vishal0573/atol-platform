import { ClockCircleOutlined, HistoryOutlined, WarningOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Button, Col, Row, Space, Tag, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { QueryState } from '@/components/QueryState';
import { usePermission } from '@/hooks/usePermission';
import { formatDateTime } from '@/lib/dates';
import { statusColours } from '@/theme';
import {
  FormDrawer,
  MasterTable,
  Toolbar,
  useListParams,
  type MasterColumn,
} from '../masters/shared';
import { useSupplyList } from '../supply/api';
import { BlacklistTag, BranchSelect, FleetStatusChip, VehicleTypeSelect } from '../supply/ui';
import type { FleetBoardRow } from './api';
import { HistoryDrawer, windowText } from './HistoryDrawer';
import { MatchingPreview } from './MatchingPreview';
import { StatusForm } from './StatusForm';

function StaleTag() {
  const { t } = useTranslation();
  const c = statusColours.amber;
  return (
    <Tag
      icon={<ClockCircleOutlined style={{ color: c.solid }} />}
      style={{ background: c.tint, borderColor: c.solid, color: c.text, marginInlineEnd: 0 }}
    >
      {t('fleet.stale')}
    </Tag>
  );
}

/** Own-fleet availability board for a branch (ATOL-306, W-FLT-01/02) with a matching preview. */
export default function FleetPage() {
  const { t } = useTranslation();
  const canPreview = usePermission('supply.view_eligible_vendors');
  const list = useListParams(['homeBranchId', 'vehicleTypeId']);
  const query = useSupplyList<FleetBoardRow>('/fleet/own', {
    page: list.page,
    pageSize: list.pageSize,
    ...list.values,
  });
  const [setting, setSetting] = useState<FleetBoardRow | null>(null);
  const [history, setHistory] = useState<FleetBoardRow | null>(null);

  const next = (r: FleetBoardRow) => {
    const w = r.upcomingWindows.find((x) => x.status !== 'AVAILABLE' && x.toAt);
    return w
      ? `${t(`status.fleet_vehicle.${w.status.toLowerCase()}`)}: ${windowText(w, t)}`
      : t('common.dash');
  };

  const columns: MasterColumn<FleetBoardRow>[] = [
    {
      key: 'reg',
      title: t('supply.vehicle.field.reg_no'),
      priority: 1,
      render: (r) => (
        <Space size={4} wrap>
          <Typography.Text strong>{r.regNo}</Typography.Text>
          {r.blacklisted && <BlacklistTag text={t('supply.blacklisted')} />}
        </Space>
      ),
    },
    {
      key: 'type',
      title: t('supply.vehicle.field.type'),
      priority: 1,
      render: (r) => r.vehicleType.name,
    },
    {
      key: 'status',
      title: t('fleet.col.now'),
      priority: 1,
      render: (r) => (
        <Space size={4} wrap>
          <FleetStatusChip status={r.effectiveStatus} />
          {r.stale && <StaleTag />}
        </Space>
      ),
    },
    {
      key: 'branch',
      title: t('supply.vehicle.field.home_branch'),
      priority: 2,
      render: (r) => r.homeBranch?.name ?? t('common.dash'),
    },
    {
      key: 'loc',
      title: t('supply.vehicle.field.location'),
      priority: 2,
      render: (r) => r.currentLocation?.name ?? t('common.dash'),
    },
    { key: 'next', title: t('fleet.col.window'), priority: 3, render: next },
    {
      key: 'upd',
      title: t('fleet.col.updated'),
      priority: 3,
      render: (r) => (r.lastUpdatedAt ? formatDateTime(r.lastUpdatedAt) : t('fleet.never')),
    },
  ];

  const actions = (r: FleetBoardRow) => (
    <Space wrap>
      <Button size="small" type="primary" onClick={() => setSetting(r)}>
        {t('fleet.action.set_status')}
      </Button>
      <Button size="small" icon={<HistoryOutlined />} onClick={() => setHistory(r)}>
        {t('fleet.action.history')}
      </Button>
    </Space>
  );

  return (
    <PageContainer title={t('fleet.title')}>
      <Row gutter={[16, 16]}>
        <Col xs={24} xl={canPreview ? 15 : 24}>
          <Toolbar>
            <div style={{ width: 220, maxWidth: '100%' }}>
              <BranchSelect
                value={list.values.homeBranchId || undefined}
                onChange={(v) => list.set({ homeBranchId: v || undefined })}
              />
            </div>
            <div style={{ width: 220, maxWidth: '100%' }}>
              <VehicleTypeSelect
                value={list.values.vehicleTypeId || undefined}
                onChange={(v) =>
                  list.set({ vehicleTypeId: (v as string | undefined) || undefined })
                }
              />
            </div>
          </Toolbar>
          <QueryState
            query={query}
            isEmpty={(d) => d.data.length === 0}
            empty={{
              filtered: list.filtered,
              onClearFilters: list.clear,
              title: list.filtered ? undefined : t('fleet.empty'),
            }}
          >
            {(d) => (
              <MasterTable
                rows={d.data}
                total={d.meta.total}
                page={list.page}
                pageSize={list.pageSize}
                onPageChange={list.setPage}
                loading={query.isFetching}
                columns={columns}
                actionsTitle={t('supply.field.actions')}
                actions={actions}
                renderCard={(r) => (
                  <Space direction="vertical" size={4} style={{ width: '100%' }}>
                    <Typography.Text strong>{r.regNo}</Typography.Text>
                    <Space size={4} wrap>
                      <FleetStatusChip status={r.effectiveStatus} />
                      {r.stale && <StaleTag />}
                      {r.blacklisted && <BlacklistTag text={t('supply.blacklisted')} />}
                    </Space>
                    <Typography.Text type="secondary">
                      {[r.vehicleType.name, r.currentLocation?.name].filter(Boolean).join(' · ')}
                    </Typography.Text>
                    {next(r) !== t('common.dash') && (
                      <Typography.Text type="secondary">
                        <WarningOutlined /> {next(r)}
                      </Typography.Text>
                    )}
                  </Space>
                )}
              />
            )}
          </QueryState>
        </Col>
        {canPreview && (
          <Col xs={24} xl={9}>
            <MatchingPreview />
          </Col>
        )}
      </Row>
      <FormDrawer
        open={!!setting}
        title={t('fleet.status.title', { reg: setting?.regNo })}
        onClose={() => setSetting(null)}
      >
        {(setDirty) =>
          setting && (
            <StatusForm vehicle={setting} onDone={() => setSetting(null)} setDirty={setDirty} />
          )
        }
      </FormDrawer>
      <HistoryDrawer vehicle={history} onClose={() => setHistory(null)} />
    </PageContainer>
  );
}
