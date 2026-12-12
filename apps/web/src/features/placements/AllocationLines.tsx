import { CheckOutlined, EditOutlined, PlusOutlined, RollbackOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Flex, Input, Space, Table, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { toAppError } from '@/api/problem';
import { FormField } from '@/components/Form';
import { RateCell } from '@/components/RateCell';
import { StatusChip } from '@/components/StatusChip';
import { ActionDialog } from '@/features/enquiries/ActionDialog';
import { demandKeys } from '@/features/enquiries/api';
import { applyDemandErrors } from '@/features/enquiries/formErrors';
import { ReasonSelect } from '@/features/enquiries/pickers';
import { SourceTag } from '@/features/enquiries/SourceTag';
import { useBp } from '@/hooks/useBp';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { usePermission } from '@/hooks/usePermission';
import { formatDateTime } from '@/lib/dates';
import { type Allocation, type Placement } from './api';
import { formatMobile } from '@/lib/phone';
import { backOutSchema } from './allocationSchemas';
import { AddLineDialog, LineDialog } from './AllocationDialogs';

type Dlg = { kind: 'add' } | { kind: 'edit' | 'confirm' | 'backout'; line: Allocation } | null;

/** W-PLC-03/04: allocation lines, add / edit / confirm / back out, and confirm-all. */
export function AllocationLines({ p, refetch }: { p: Placement; refetch: () => void }) {
  const { t } = useTranslation();
  const bp = useBp();
  const canAllocate = usePermission('placements.allocate');
  const canConfirm = usePermission('placements.confirm');
  const canOwnFleet = usePermission('placements.own_fleet');
  const [dlg, setDlg] = useState<Dlg>(null);
  const [confirmAllErrors, setConfirmAllErrors] = useState<string[]>([]);
  const active = p.actions.includes('derive');
  // any line shows a rate only when the server sent one (rates.view / allocation duty)
  const showRate = p.allocations.some((a) => a.ratePaise !== undefined) || canAllocate;
  const lines = p.allocations.filter((a) => a.status !== 'CANCELLED');
  const selected = lines.filter((a) => a.status === 'SELECTED').length;
  const invalidate = [demandKeys.placements as unknown as string[]];

  const call = useIdempotentMutation<
    { method: 'post' | 'patch'; path: string; body: object },
    Placement
  >({
    mutationFn: async ({ method, path, body }, config) =>
      (await api[method]<Placement>(`/placements/${p.id}/${path}`, body, config)).data,
    invalidate,
  });
  const close = () => setDlg(null);
  const conflict = () => {
    close();
    refetch();
  };

  const confirmAll = async () => {
    setConfirmAllErrors([]);
    try {
      await call.mutateAsync({ method: 'post', path: 'confirm', body: { version: p.version } });
      notify.success(t('plc.msg.confirmed_all'));
    } catch (e) {
      const err = toAppError(e);
      if (err.code === 'MISSING_VEHICLE_DETAILS')
        setConfirmAllErrors([...applyDemandErrors(null, e).messages, t('plc.line.missing_hint')]);
    }
  };

  const rate = (v: number | undefined | null) => (v === undefined ? null : <RateCell paise={v} />);

  const actionsFor = (l: Allocation, compact = false) => (
    <Space wrap size={4}>
      {canAllocate && ['SELECTED', 'CONFIRMED'].includes(l.status) && l.source !== 'OWN_FLEET' && (
        <Button
          size="small"
          icon={<EditOutlined />}
          aria-label={compact ? t('plc.line.edit') : undefined}
          title={compact ? t('plc.line.edit') : undefined}
          onClick={() => setDlg({ kind: 'edit', line: l })}
        >
          {compact ? null : t('plc.line.edit')}
        </Button>
      )}
      {canConfirm && l.status === 'SELECTED' && (
        <Button
          size="small"
          type="primary"
          icon={<CheckOutlined />}
          onClick={() => setDlg({ kind: 'confirm', line: l })}
        >
          {t('plc.line.confirm')}
        </Button>
      )}
      {canAllocate && ['SELECTED', 'CONFIRMED'].includes(l.status) && (
        <Button
          size="small"
          danger
          icon={<RollbackOutlined />}
          aria-label={compact ? t('plc.line.back_out') : undefined}
          title={compact ? t('plc.line.back_out') : undefined}
          onClick={() => setDlg({ kind: 'backout', line: l })}
        >
          {compact ? null : t('plc.line.back_out')}
        </Button>
      )}
    </Space>
  );

  const vehicleCell = (l: Allocation) =>
    l.vehicleRegNo ? (
      l.vehicleRegNo
    ) : (
      <Typography.Text type="secondary">{t('plc.line.awaiting_details')}</Typography.Text>
    );
  const driverCell = (l: Allocation) =>
    l.driverName || l.driverMobile
      ? [l.driverName, formatMobile(l.driverMobile)].filter(Boolean).join(' · ')
      : t('common.dash');

  return (
    <Card
      size="small"
      title={t('plc.line.title')}
      extra={
        <Space wrap>
          {canConfirm && selected > 0 && (
            <Button
              icon={<CheckOutlined />}
              loading={call.isPending}
              onClick={() => void confirmAll()}
            >
              {t('plc.line.confirm_all')}
            </Button>
          )}
          {canAllocate && active && p.quantities.pending > 0 && (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setDlg({ kind: 'add' })}>
              {t('plc.line.add')}
            </Button>
          )}
        </Space>
      }
    >
      {confirmAllErrors.length > 0 && (
        <Alert
          type="error"
          showIcon
          role="alert"
          style={{ marginBottom: 12 }}
          message={t('err.missing_vehicle_details')}
          description={confirmAllErrors.join(' ')}
        />
      )}
      {bp === 'xs' ? (
        <Flex vertical gap={8}>
          {lines.length === 0 && (
            <Typography.Text type="secondary">{t('plc.line.none')}</Typography.Text>
          )}
          {lines.map((l) => (
            <Card size="small" key={l.id} type="inner" data-testid="allocation-line">
              <Flex justify="space-between" gap={8} wrap>
                <Typography.Text strong>
                  #{l.lineNo} · {l.vendor?.firm ?? t('plc.line.own_fleet')}
                </Typography.Text>
                <StatusChip entity="allocation_line" status={l.status.toLowerCase() as 'pending'} />
              </Flex>
              <Space direction="vertical" size={2} style={{ marginTop: 6 }}>
                <SourceTag source={l.source} />
                <span>{vehicleCell(l)}</span>
                <span>{driverCell(l)}</span>
                {rate(l.ratePaise)}
              </Space>
              <div style={{ marginTop: 8 }}>{actionsFor(l)}</div>
            </Card>
          ))}
        </Flex>
      ) : (
        <Table<Allocation>
          size="small"
          rowKey="id"
          pagination={false}
          dataSource={lines}
          scroll={{ x: 'max-content' }}
          locale={{ emptyText: t('plc.line.none') }}
          onRow={() => ({ 'data-testid': 'allocation-line' }) as never}
          columns={[
            { title: '#', dataIndex: 'lineNo', width: 48 },
            { title: t('plc.line.source'), render: (_v, l) => <SourceTag source={l.source} /> },
            {
              title: t('plc.line.vendor'),
              render: (_v, l) => l.vendor?.firm ?? t('plc.line.own_fleet'),
            },
            { title: t('plc.line.vehicle'), render: (_v, l) => vehicleCell(l) },
            { title: t('plc.line.driver'), render: (_v, l) => driverCell(l) },
            ...(showRate && p.allocations.some((a) => a.ratePaise !== undefined)
              ? [
                  {
                    title: t('plc.line.rate'),
                    align: 'right' as const,
                    render: (_v: unknown, l: Allocation) => rate(l.ratePaise),
                  },
                ]
              : []),
            {
              title: t('plc.line.reporting'),
              render: (_v, l) => (l.reportingAt ? formatDateTime(l.reportingAt) : t('common.dash')),
            },
            {
              title: t('enq.field.status'),
              render: (_v, l) => (
                <StatusChip entity="allocation_line" status={l.status.toLowerCase() as 'pending'} />
              ),
            },
            { title: '', key: 'a', render: (_v, l) => actionsFor(l, true) },
          ]}
        />
      )}

      <AddLineDialog
        open={dlg?.kind === 'add'}
        p={p}
        canOwnFleet={canOwnFleet}
        canRate={canAllocate}
        onClose={close}
        onConflict={conflict}
        run={async (body) => {
          await call.mutateAsync({ method: 'post', path: 'allocations', body });
          notify.success(t('plc.msg.line_added'));
        }}
      />
      <LineDialog
        open={dlg?.kind === 'edit' || dlg?.kind === 'confirm'}
        mode={dlg?.kind === 'confirm' ? 'confirm' : 'edit'}
        line={dlg && 'line' in dlg ? dlg.line : undefined}
        canRate={canAllocate}
        onClose={close}
        onConflict={conflict}
        run={async (line, mode, body) => {
          await call.mutateAsync({
            method: mode === 'confirm' ? 'post' : 'patch',
            path: `allocations/${line.lineNo}${mode === 'confirm' ? '/confirm' : ''}`,
            body,
          });
          notify.success(t(mode === 'confirm' ? 'plc.msg.line_confirmed' : 'plc.msg.line_saved'));
        }}
      />
      <ActionDialog
        open={dlg?.kind === 'backout'}
        title={t('plc.line.back_out')}
        okText={t('plc.line.back_out')}
        danger
        schema={backOutSchema}
        defaults={{ reasonCodeId: undefined, remarks: '' }}
        onClose={close}
        onConflict={conflict}
        intro={
          dlg && 'line' in dlg ? (
            <Typography.Paragraph>
              {t('plc.line.back_out_help', {
                line: dlg.line.lineNo,
                vendor: dlg.line.vendor?.firm ?? t('plc.line.own_fleet'),
              })}
            </Typography.Paragraph>
          ) : undefined
        }
        onSubmit={async (v) => {
          if (!dlg || !('line' in dlg)) return;
          await call.mutateAsync({
            method: 'post',
            path: `allocations/${dlg.line.lineNo}/back-out`,
            body: { reasonCodeId: v.reasonCodeId, remarks: v.remarks || undefined },
          });
          notify.success(t('plc.msg.line_backed_out'));
        }}
      >
        {() => (
          <>
            <FormField
              name="reasonCodeId"
              label={t('enq.field.reason')}
              render={(f, invalid, id) => (
                <ReasonSelect
                  type="BACKOUT"
                  id={id}
                  value={f.value}
                  onChange={f.onChange}
                  invalid={invalid}
                />
              )}
            />
            <FormField
              name="remarks"
              label={t('enq.field.remarks')}
              render={(f, _i, id) => (
                <Input.TextArea
                  id={id}
                  rows={2}
                  maxLength={300}
                  value={f.value ?? ''}
                  onChange={f.onChange}
                />
              )}
            />
          </>
        )}
      </ActionDialog>
    </Card>
  );
}
