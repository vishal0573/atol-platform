import { DeleteOutlined } from '@ant-design/icons';
import { AutoComplete, Button, Card, Col, InputNumber, Row } from 'antd';
import { useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { FormField } from '@/components/Form';
import { MoneyInput } from '@/components/MoneyInput';
import { UnitInputNumber } from '@/components/UnitInputNumber';
import { useOptions } from '@/hooks/useOptions';
import type { Enquiry } from './api';
import { weightMaxFor, type CargoClass } from './cargo';
import { CargoFields } from './CargoFields';
import { DateTimeInput } from './fields';
import { RoutePicker, VehicleTypeSelect } from './pickers';

export function LineEditor({
  index,
  showLoading,
  canClientRate,
  onRemove,
  enquiry,
}: {
  index: number;
  showLoading: boolean;
  canClientRate: boolean;
  onRemove?: () => void;
  enquiry?: Enquiry;
}) {
  const { t } = useTranslation();
  const materials = useOptions('MATERIAL', { value: 'name' });
  const line = enquiry?.enquiryLines[index];
  const seed = line
    ? [
        { id: line.route.origin.id, name: line.route.origin.name, state: '' },
        { id: line.route.destination.id, name: line.route.destination.name, state: '' },
      ]
    : undefined;
  const n = `lines.${index}` as const;
  const cargoClass = useWatch({ name: `${n}.cargoClass` }) as CargoClass | undefined;
  return (
    <Card
      size="small"
      type="inner"
      style={{ marginBottom: 12 }}
      title={t('enq.form.line_n', { n: index + 1 })}
      extra={
        onRemove && (
          <Button
            type="text"
            danger
            icon={<DeleteOutlined />}
            onClick={onRemove}
            aria-label={t('enq.form.remove_line', { n: index + 1 })}
          >
            {t('enq.form.remove')}
          </Button>
        )
      }
    >
      <FormField
        name={`${n}.route`}
        label={t('enq.field.route')}
        render={(field, invalid) => (
          <RoutePicker
            value={field.value as never}
            onChange={field.onChange}
            invalid={invalid}
            seed={seed}
          />
        )}
      />
      <CargoFields prefix={`${n}.`} vehicleTypeName={`${n}.vehicleTypeId`} />
      <Row gutter={16}>
        <Col xs={24} md={12}>
          <FormField
            name={`${n}.vehicleTypeId`}
            label={t('enq.field.vehicle_type')}
            render={(field, invalid, id) => (
              <VehicleTypeSelect
                id={id}
                value={field.value as string | undefined}
                onChange={field.onChange}
                onBlur={field.onBlur}
                invalid={invalid}
              />
            )}
          />
        </Col>
        <Col xs={12} md={6}>
          <FormField
            name={`${n}.qty`}
            label={t('enq.field.vehicles')}
            render={(field, invalid, id) => (
              <InputNumber
                id={id}
                min={1}
                max={99}
                precision={0}
                inputMode="numeric"
                value={field.value as number | null}
                onChange={(v) => field.onChange(v)}
                onBlur={field.onBlur}
                status={invalid ? 'error' : undefined}
                style={{ width: '100%' }}
              />
            )}
          />
        </Col>
        {showLoading && (
          <Col xs={24} md={12}>
            <FormField
              name={`${n}.loadingAt`}
              label={t('enq.field.loading_at')}
              render={(field, invalid, id) => (
                <DateTimeInput
                  id={id}
                  value={field.value as string | undefined}
                  onChange={field.onChange}
                  invalid={invalid}
                />
              )}
            />
          </Col>
        )}
        <Col xs={24} md={12}>
          <FormField
            name={`${n}.material`}
            label={t('enq.field.material')}
            render={(field, invalid, id) => (
              <AutoComplete
                id={id}
                value={(field.value as string | undefined) ?? ''}
                onChange={field.onChange}
                onBlur={field.onBlur}
                options={materials}
                filterOption={(input, o) =>
                  `${o?.value ?? ''} ${typeof o?.label === 'string' ? o.label : ''}`
                    .toLowerCase()
                    .includes(input.toLowerCase())
                }
                maxLength={100}
                status={invalid ? 'error' : undefined}
              />
            )}
          />
        </Col>
        <Col xs={12} md={6}>
          <FormField
            name={`${n}.weightT`}
            label={t(
              cargoClass && cargoClass !== 'STANDARD'
                ? 'enq.cargo.weight_required'
                : 'enq.field.weight',
            )}
            render={(field, invalid, id) => (
              <UnitInputNumber
                id={id}
                min={0.1}
                max={weightMaxFor(cargoClass, 60)}
                step={0.5}
                precision={1}
                inputMode="decimal"
                value={field.value as number | null}
                onChange={(v) => field.onChange(v)}
                status={invalid ? 'error' : undefined}
                unit={t('enq.unit.tonne')}
              />
            )}
          />
        </Col>
        {canClientRate && (
          <Col xs={12} md={6}>
            <FormField
              name={`${n}.targetRupees`}
              label={t('enq.field.target_rate')}
              render={(field, invalid, id) => (
                <MoneyInput
                  id={id}
                  min={1}
                  precision={0}
                  value={field.value as number | null}
                  onChange={(v) => field.onChange(v)}
                  status={invalid ? 'error' : undefined}
                />
              )}
            />
          </Col>
        )}
      </Row>
    </Card>
  );
}
