import { Alert, Col, Row, Segmented, Select } from 'antd';
import { useTranslation } from 'react-i18next';
import { useWatch } from 'react-hook-form';
import { FormField } from '@/components/Form';
import { UnitInputNumber } from '@/components/UnitInputNumber';
import { useVehicleTypes } from './api';
import {
  CARGO_CLASSES,
  LOAD_TYPES,
  MAX_CARGO_DIM_FT,
  MAX_CARGO_WEIGHT_T,
  vehicleFitsCargo,
} from './cargo';
import type { CargoClass } from './cargo';

/**
 * Load type (FTL / part load) and load class (standard / ODC / overweight). ODC reveals the cargo length, width and
 * height. `prefix` is the form path of the record (for example `lines.0.`); `weightName` adds the cargo weight input
 * (the enquiry line has its own weight field and leaves it out). Inside a <Form> provider.
 */
/** Warning (never a block) when the chosen vehicle type is marked for a lighter class than the load (D-115). */
function CargoFitWarning({ cls, vehicleTypeName }: { cls?: CargoClass; vehicleTypeName: string }) {
  const { t } = useTranslation();
  const typeId = useWatch({ name: vehicleTypeName }) as string | undefined;
  const types = useVehicleTypes();
  const type = types.data?.find((v) => v.id === typeId);
  if (!type || vehicleFitsCargo(type.cargoClass, cls)) return null;
  return (
    <Alert
      type="warning"
      showIcon
      style={{ marginBottom: 16 }}
      message={t('enq.cargo.fit_warning', {
        type: type.name,
        cls: t(`enq.cargo.classes.${cls}`),
      })}
    />
  );
}

export function CargoFields({
  prefix = '',
  weightName,
  vehicleTypeName,
}: {
  prefix?: string;
  weightName?: string;
  /** Form path of the vehicle type field; when given, a mismatch with the load class shows a warning. */
  vehicleTypeName?: string;
}) {
  const { t } = useTranslation();
  const cls = useWatch({ name: `${prefix}cargoClass` }) as CargoClass | undefined;
  const odc = cls === 'ODC';
  const needsWeight = !!cls && cls !== 'STANDARD';
  const dim = (key: 'cargoLengthFt' | 'cargoWidthFt' | 'cargoHeightFt', label: string) => (
    <Col xs={24} md={8} key={key}>
      <FormField
        name={`${prefix}${key}`}
        label={t(label)}
        render={(field, invalid, id) => (
          <UnitInputNumber
            id={id}
            min={0.1}
            max={MAX_CARGO_DIM_FT}
            step={0.5}
            precision={1}
            inputMode="decimal"
            value={field.value as number | null}
            onChange={(v) => field.onChange(v)}
            onBlur={field.onBlur}
            status={invalid ? 'error' : undefined}
            unit={t('enq.cargo.unit.ft')}
          />
        )}
      />
    </Col>
  );
  return (
    <Row gutter={16}>
      <Col xs={24} md={12}>
        <FormField
          name={`${prefix}loadType`}
          label={t('enq.cargo.load_type')}
          render={(field) => (
            <Segmented
              block
              value={(field.value as string | undefined) ?? 'FTL'}
              onChange={(v) => field.onChange(v)}
              options={LOAD_TYPES.map((v) => ({
                value: v,
                label: t(`enq.cargo.load_types.${v}`),
              }))}
            />
          )}
        />
      </Col>
      <Col xs={24} md={12}>
        <FormField
          name={`${prefix}cargoClass`}
          label={t('enq.cargo.class')}
          render={(field, invalid, id) => (
            <Select
              id={id}
              value={(field.value as string | undefined) ?? 'STANDARD'}
              onChange={(v) => field.onChange(v)}
              onBlur={field.onBlur}
              status={invalid ? 'error' : undefined}
              options={CARGO_CLASSES.map((v) => ({
                value: v,
                label: t(`enq.cargo.classes.${v}`),
              }))}
            />
          )}
        />
      </Col>
      {odc && (
        <>
          {dim('cargoLengthFt', 'enq.cargo.length')}
          {dim('cargoWidthFt', 'enq.cargo.width')}
          {dim('cargoHeightFt', 'enq.cargo.height')}
        </>
      )}
      {weightName && (
        <Col xs={24} md={8}>
          <FormField
            name={`${prefix}${weightName}`}
            label={t(needsWeight ? 'enq.cargo.weight_required' : 'enq.cargo.weight')}
            render={(field, invalid, id) => (
              <UnitInputNumber
                id={id}
                min={0.1}
                max={MAX_CARGO_WEIGHT_T}
                step={0.5}
                precision={1}
                inputMode="decimal"
                value={field.value as number | null}
                onChange={(v) => field.onChange(v)}
                onBlur={field.onBlur}
                status={invalid ? 'error' : undefined}
                unit={t('enq.unit.tonne')}
              />
            )}
          />
        </Col>
      )}
      {vehicleTypeName && (
        <Col xs={24}>
          <CargoFitWarning cls={cls} vehicleTypeName={vehicleTypeName} />
        </Col>
      )}
    </Row>
  );
}
