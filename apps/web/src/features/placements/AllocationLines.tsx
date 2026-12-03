import { CheckOutlined, EditOutlined, PlusOutlined, RollbackOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Col, Flex, Input, Row, Select, Space, Table, Typography } from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { toAppError } from '@/api/problem';
import { FormField, vmsg } from '@/components/Form';
import { RateCell } from '@/components/RateCell';
import { StatusChip } from '@/components/StatusChip';
import { UnitInputNumber } from '@/components/UnitInputNumber';
import { ActionDialog } from '@/features/enquiries/ActionDialog';
import { demandKeys } from '@/features/enquiries/api';
import { DateTimeInput } from '@/features/enquiries/fields';
import { applyDemandErrors } from '@/features/enquiries/formErrors';
import { ReasonSelect } from '@/features/enquiries/pickers';
import { SourceTag } from '@/features/enquiries/SourceTag';
import { useBp } from '@/hooks/useBp';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { usePermission } from '@/hooks/usePermission';
import { formatDateTime } from '@/lib/dates';
import {
  ALLOCATION_SOURCES,
  useOwnFleet,
  useVendorSearch,
  type Allocation,
  type Placement,
} from './api';
import { formatMobile } from '@/lib/phone';

const MOBILE = /^(\+?91)?[6-9]\d{9}$/;
const REG = /^[A-Za-z0-9 -]{4,20}$/;

const detailFields = {
  vehicleRegNo: z
    .string()
    .trim()
    .max(20, vmsg('val.max_length', { n: 20 }))
    .refine((v) => v === '' || REG.test(v), 'plc.val.vehicle_no')
    .optional(),
  driverName: z
    .string()
    .trim()
    .max(100, vmsg('val.max_length', { n: 100 }))
    .optional(),
  driverMobile: z
    .string()
    .trim()
    .refine((v) => v === '' || MOBILE.test(v.replace(/\s/g, '')), 'val.invalid_mobile')
    .optional(),
  rate: z.number().nullable().optional(),
  reportingAt: z.string().optional(),
  overrideReason: z.string().trim().max(300).optional(),
};

const addSchema = z
  .object({
    source: z.enum(ALLOCATION_SOURCES, {
      required_error: 'val.select_required',
      invalid_type_error: 'val.select_required',
    }),
    vendorId: z.string().optional(),
    vehicleId: z.string().optional(),
    qty: z.number().nullable().optional(),
    ...detailFields,
  })
  .superRefine((v, ctx) => {
    const add = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (v.source === 'OWN_FLEET') {
      if (!v.vehicleId) add('vehicleId', 'val.select_required');
    } else {
      if (!v.vendorId) add('vendorId', 'val.select_required');
      if (v.qty == null || !Number.isInteger(v.qty) || v.qty < 1) add('qty', 'plc.val.line_qty');
    }
  });
const lineSchema = z.object(detailFields);
const backOutSchema = z.object({
  reasonCodeId: z.string({ required_error: 'val.select_required' }).min(1, 'val.select_required'),
  remarks: z.string().trim().max(300).optional(),
});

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

const detailBody = (
  v: {
    vehicleRegNo?: string;
    driverName?: string;
    driverMobile?: string;
    rate?: number | null;
    reportingAt?: string;
    overrideReason?: string;
  },
  canRate: boolean,
) => ({
  vehicleRegNo: v.vehicleRegNo || undefined,
  driverName: v.driverName || undefined,
  driverMobile: v.driverMobile ? v.driverMobile.replace(/\s/g, '') : undefined,
  ratePaise: canRate && v.rate ? Math.round(v.rate * 100) : undefined,
  reportingAt: v.reportingAt ? dayjs(v.reportingAt).toISOString() : undefined,
  overrideReason: v.overrideReason || undefined,
});

/** Vehicle, driver, rate and reporting time: shared by add, edit and confirm. */
function DetailFields({ canRate, needsOverride }: { canRate: boolean; needsOverride: boolean }) {
  const { t } = useTranslation();
  return (
    <Row gutter={12}>
      <Col xs={24} md={12}>
        <FormField
          name="vehicleRegNo"
          label={t('plc.line.vehicle')}
          extra={t('plc.line.vehicle_help')}
          render={(f, invalid, id) => (
            <Input
              id={id}
              value={f.value ?? ''}
              onChange={(e) => f.onChange(e.target.value.toUpperCase())}
              onBlur={f.onBlur}
              maxLength={20}
              autoCapitalize="characters"
              status={invalid ? 'error' : undefined}
            />
          )}
        />
      </Col>
      <Col xs={24} md={12}>
        <FormField
          name="driverName"
          label={t('plc.line.driver_name')}
          render={(f, invalid, id) => (
            <Input
              id={id}
              value={f.value ?? ''}
              onChange={f.onChange}
              onBlur={f.onBlur}
              maxLength={100}
              status={invalid ? 'error' : undefined}
            />
          )}
        />
      </Col>
      <Col xs={24} md={12}>
        <FormField
          name="driverMobile"
          label={t('plc.line.driver_mobile')}
          render={(f, invalid, id) => (
            <Input
              id={id}
              value={f.value ?? ''}
              onChange={f.onChange}
              onBlur={f.onBlur}
              inputMode="tel"
              maxLength={14}
              status={invalid ? 'error' : undefined}
            />
          )}
        />
      </Col>
      {canRate && (
        <Col xs={24} md={12}>
          <FormField
            name="rate"
            label={t('plc.line.rate')}
            render={(f, invalid, id) => (
              <UnitInputNumber
                id={id}
                min={1}
                precision={0}
                inputMode="numeric"
                value={f.value as number | null}
                onChange={(v) => f.onChange(v)}
                status={invalid ? 'error' : undefined}
                unit={t('enq.unit.rupees')}
              />
            )}
          />
        </Col>
      )}
      <Col xs={24} md={12}>
        <FormField
          name="reportingAt"
          label={t('plc.line.reporting')}
          render={(f, invalid, id) => (
            <DateTimeInput id={id} value={f.value} onChange={f.onChange} invalid={invalid} />
          )}
        />
      </Col>
      {needsOverride && (
        <Col xs={24}>
          <FormField
            name="overrideReason"
            label={t('plc.line.override_reason')}
            render={(f, _i, id) => (
              <Input id={id} value={f.value ?? ''} onChange={f.onChange} maxLength={300} />
            )}
          />
        </Col>
      )}
    </Row>
  );
}

function AddLineDialog({
  open,
  p,
  canOwnFleet,
  canRate,
  onClose,
  onConflict,
  run,
}: {
  open: boolean;
  p: Placement;
  canOwnFleet: boolean;
  canRate: boolean;
  onClose: () => void;
  onConflict: () => void;
  run: (body: object) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [overlap, setOverlap] = useState(false);
  return (
    <ActionDialog
      open={open}
      title={t('plc.line.add')}
      okText={t('plc.line.add_ok')}
      schema={addSchema}
      defaults={{
        source: undefined,
        vendorId: undefined,
        vehicleId: undefined,
        qty: 1,
        vehicleRegNo: '',
        driverName: '',
        driverMobile: '',
        rate: null,
      }}
      onClose={onClose}
      onConflict={onConflict}
      intro={
        <Typography.Paragraph type="secondary">
          {t('plc.line.pending_help', { count: p.quantities.pending })}
        </Typography.Paragraph>
      }
      onSubmit={async (v) => {
        try {
          await run({
            source: v.source,
            vendorId: v.source === 'OWN_FLEET' ? undefined : v.vendorId,
            vehicleId: v.source === 'OWN_FLEET' ? v.vehicleId : undefined,
            qty: v.source === 'OWN_FLEET' ? undefined : (v.qty ?? 1),
            ...detailBody(v, canRate),
          });
        } catch (e) {
          if (toAppError(e).params['reason'] === 'VEHICLE_OVERLAP') setOverlap(true);
          throw e;
        }
      }}
    >
      {(form) => {
        const source = form.watch('source');
        return (
          <>
            <FormField
              name="source"
              label={t('plc.line.source')}
              render={(f, invalid, id) => (
                <Select
                  id={id}
                  value={f.value}
                  status={invalid ? 'error' : undefined}
                  onChange={(v) => {
                    f.onChange(v);
                    form.setValue('vendorId', undefined);
                    form.setValue('vehicleId', undefined);
                  }}
                  options={ALLOCATION_SOURCES.filter((s) => s !== 'OWN_FLEET' || canOwnFleet).map(
                    (s) => ({
                      value: s,
                      label: t(`enq.source.${s}`),
                    }),
                  )}
                  placeholder={t('plc.pick.source')}
                />
              )}
            />
            {source === 'OWN_FLEET' ? (
              <FormField
                name="vehicleId"
                label={t('plc.line.own_vehicle')}
                render={(f, invalid, id) => (
                  <OwnVehicleSelect
                    id={id}
                    value={f.value}
                    onChange={f.onChange}
                    invalid={invalid}
                  />
                )}
              />
            ) : (
              source && (
                <Row gutter={12}>
                  <Col xs={24} md={16}>
                    <FormField
                      name="vendorId"
                      label={t('plc.line.vendor')}
                      render={(f, invalid, id) => (
                        <VendorSelect
                          id={id}
                          type={source}
                          value={f.value}
                          onChange={f.onChange}
                          invalid={invalid}
                        />
                      )}
                    />
                  </Col>
                  <Col xs={24} md={8}>
                    <FormField
                      name="qty"
                      label={t('plc.line.vehicles_count')}
                      render={(f, invalid, id) => (
                        <UnitInputNumber
                          id={id}
                          min={1}
                          max={p.quantities.pending}
                          precision={0}
                          inputMode="numeric"
                          value={f.value as number | null}
                          onChange={(v) => f.onChange(v)}
                          status={invalid ? 'error' : undefined}
                        />
                      )}
                    />
                  </Col>
                </Row>
              )
            )}
            <DetailFields canRate={canRate} needsOverride={overlap} />
          </>
        );
      }}
    </ActionDialog>
  );
}

function LineDialog({
  open,
  mode,
  line,
  canRate,
  onClose,
  onConflict,
  run,
}: {
  open: boolean;
  mode: 'edit' | 'confirm';
  line?: Allocation;
  canRate: boolean;
  onClose: () => void;
  onConflict: () => void;
  run: (line: Allocation, mode: 'edit' | 'confirm', body: object) => Promise<void>;
}) {
  const { t } = useTranslation();
  const [overlap, setOverlap] = useState(false);
  return (
    <ActionDialog
      open={open}
      title={t(mode === 'confirm' ? 'plc.line.confirm_title' : 'plc.line.edit_title', {
        line: line?.lineNo,
      })}
      okText={t(mode === 'confirm' ? 'plc.line.confirm' : 'common.button.save')}
      schema={lineSchema}
      defaults={{
        vehicleRegNo: line?.vehicleRegNo ?? '',
        driverName: line?.driverName ?? '',
        driverMobile: line?.driverMobile ?? '',
        rate: line?.ratePaise ? line.ratePaise / 100 : null,
        reportingAt: line?.reportingAt ?? undefined,
      }}
      onClose={onClose}
      onConflict={onConflict}
      intro={
        mode === 'confirm' ? (
          <Typography.Paragraph type="secondary">{t('plc.line.confirm_help')}</Typography.Paragraph>
        ) : undefined
      }
      onSubmit={async (v) => {
        if (!line) return;
        try {
          await run(line, mode, detailBody(v, canRate));
        } catch (e) {
          if (toAppError(e).params['reason'] === 'VEHICLE_OVERLAP') setOverlap(true);
          throw e;
        }
      }}
    >
      {() => <DetailFields canRate={canRate} needsOverride={overlap} />}
    </ActionDialog>
  );
}

function VendorSelect({
  id,
  type,
  value,
  onChange,
  invalid,
}: {
  id?: string;
  type: string;
  value?: string;
  onChange?: (v?: string) => void;
  invalid?: boolean;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const res = useVendorSearch(text.trim(), type);
  return (
    <Select
      id={id}
      showSearch
      allowClear
      filterOption={false}
      value={value}
      onChange={(v) => onChange?.(v as string | undefined)}
      onSearch={setText}
      loading={res.isFetching}
      status={invalid ? 'error' : undefined}
      options={(res.data ?? []).map((v) => ({
        value: v.id,
        label: v.code ? `${v.firm} (${v.code})` : v.firm,
      }))}
      placeholder={t('plc.pick.vendor')}
      notFoundContent={t('state.empty.no_results')}
    />
  );
}

function OwnVehicleSelect({
  id,
  value,
  onChange,
  invalid,
}: {
  id?: string;
  value?: string;
  onChange?: (v?: string) => void;
  invalid?: boolean;
}) {
  const { t } = useTranslation();
  const res = useOwnFleet(true);
  return (
    <Select
      id={id}
      showSearch
      optionFilterProp="label"
      allowClear
      value={value}
      onChange={(v) => onChange?.(v as string | undefined)}
      loading={res.isPending}
      status={invalid ? 'error' : undefined}
      options={(res.data ?? []).map((v) => ({
        value: v.id,
        label: `${v.regNo} · ${v.vehicleType.name}`,
      }))}
      placeholder={t('plc.pick.own_vehicle')}
      notFoundContent={t('plc.line.no_own_vehicle')}
    />
  );
}
