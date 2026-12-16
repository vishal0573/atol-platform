import { Col, Input, Row, Select, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toAppError } from '@/api/problem';
import { FormField } from '@/components/Form';
import { MoneyInput } from '@/components/MoneyInput';
import { UnitInputNumber } from '@/components/UnitInputNumber';
import { VehicleNoInput } from '@/components/VehicleNoInput';
import { ActionDialog } from '@/features/enquiries/ActionDialog';
import { DateTimeInput } from '@/features/enquiries/fields';
import {
  ALLOCATION_SOURCES,
  useOwnFleet,
  useVendorSearch,
  type Allocation,
  type Placement,
} from './api';
import { detailBody, lineSchema, addSchema } from './allocationSchemas';

/** Vehicle, driver, rate and reporting time: shared by add, edit and confirm. */
export function DetailFields({
  canRate,
  needsOverride,
}: {
  canRate: boolean;
  needsOverride: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Row gutter={12}>
      <Col xs={24} md={12}>
        <FormField
          name="vehicleRegNo"
          label={t('plc.line.vehicle')}
          extra={t('plc.line.vehicle_help')}
          render={(f, invalid, id) => (
            <VehicleNoInput
              id={id}
              value={f.value ?? ''}
              onChange={f.onChange}
              onBlur={f.onBlur}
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
              <MoneyInput
                id={id}
                min={1}
                precision={0}
                value={f.value as number | null}
                onChange={(v) => f.onChange(v)}
                status={invalid ? 'error' : undefined}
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

export interface AddLinePrefill {
  source: (typeof ALLOCATION_SOURCES)[number];
  vendorId?: string;
  vendorLabel?: string;
  vehicleId?: string;
  vehicleRegNo?: string;
}

export function AddLineDialog({
  open,
  p,
  canOwnFleet,
  canRate,
  prefill,
  onClose,
  onConflict,
  run,
}: {
  open: boolean;
  p: Placement;
  canOwnFleet: boolean;
  canRate: boolean;
  /** Start the form with a known vendor / vehicle (return-load suggestions). */
  prefill?: AddLinePrefill;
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
        source: prefill?.source,
        vendorId: prefill?.vendorId,
        vehicleId: prefill?.vehicleId,
        qty: 1,
        vehicleRegNo: prefill?.vehicleRegNo ?? '',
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
                          seed={
                            prefill?.vendorId && prefill.vendorLabel
                              ? { id: prefill.vendorId, label: prefill.vendorLabel }
                              : undefined
                          }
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

export function LineDialog({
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

export function VendorSelect({
  id,
  type,
  seed,
  value,
  onChange,
  invalid,
}: {
  id?: string;
  type: string;
  /** A vendor known up front, so its name shows before any search. */
  seed?: { id: string; label: string };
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
      options={[
        ...(seed && !(res.data ?? []).some((v) => v.id === seed.id)
          ? [{ value: seed.id, label: seed.label }]
          : []),
        ...(res.data ?? []).map((v) => ({
          value: v.id,
          label: v.code ? `${v.firm} (${v.code})` : v.firm,
        })),
      ]}
      placeholder={t('plc.pick.vendor')}
      notFoundContent={t('state.empty.no_results')}
    />
  );
}

export function OwnVehicleSelect({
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
