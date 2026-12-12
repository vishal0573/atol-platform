import { Card, Col, Input, Row, Select } from 'antd';
import { useFormContext } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { FormField } from '@/components/Form';
import { UnitInputNumber } from '@/components/UnitInputNumber';
import { DURATIONS, type EnquiryType } from './api';
import { DateInput, DateTimeInput } from './fields';
import { monthsOf, type EnquiryFormValues } from './schemas';

export function ContractCard({ duration }: { duration: string }) {
  const { t } = useTranslation();
  const { setValue } = useFormContext<EnquiryFormValues>();
  return (
    <Card size="small" title={t('enq.form.section_contract')} style={{ marginBottom: 16 }}>
      <Row gutter={16}>
        <Col xs={24} md={8}>
          <FormField
            name="duration"
            label={t('enq.field.duration')}
            render={(field) => (
              <Select
                value={field.value}
                onChange={(v) => {
                  field.onChange(v);
                  const m = monthsOf(v);
                  if (m) setValue('contract.months', m);
                }}
                options={DURATIONS.filter((d) => d !== 'IMMEDIATE').map((d) => ({
                  value: d,
                  label: t(`enq.duration.${d}`),
                }))}
              />
            )}
          />
        </Col>
        {duration === 'CUSTOM' && (
          <Col xs={24} md={8}>
            <FormField
              name="contract.months"
              label={t('enq.field.months')}
              render={(field, invalid, id) => (
                <UnitInputNumber
                  id={id}
                  min={1}
                  max={60}
                  precision={0}
                  value={field.value as number | null}
                  onChange={(v) => field.onChange(v)}
                  status={invalid ? 'error' : undefined}
                  unit={t('enq.unit.months')}
                />
              )}
            />
          </Col>
        )}
        <Col xs={24} md={8}>
          <FormField
            name="contract.monthlyQty"
            label={t('enq.field.monthly_qty')}
            render={(field, invalid, id) => (
              <UnitInputNumber
                id={id}
                min={1}
                max={500}
                precision={0}
                value={field.value as number | null}
                onChange={(v) => field.onChange(v)}
                status={invalid ? 'error' : undefined}
                unit={t('enq.unit.vehicles_month')}
              />
            )}
          />
        </Col>
        <Col xs={24} md={8}>
          <FormField
            name="contract.startOn"
            label={t('enq.field.start_on')}
            render={(field, invalid, id) => (
              <DateInput
                id={id}
                value={field.value as string | undefined}
                onChange={field.onChange}
                invalid={invalid}
              />
            )}
          />
        </Col>
      </Row>
    </Card>
  );
}

export function RfqCard() {
  const { t } = useTranslation();
  return (
    <Card size="small" title={t('enq.form.section_rfq')} style={{ marginBottom: 16 }}>
      <Row gutter={16}>
        <Col xs={24} md={8}>
          <FormField
            name="duration"
            label={t('enq.field.duration')}
            render={(field) => (
              <Select
                value={field.value}
                onChange={field.onChange}
                options={DURATIONS.map((d) => ({ value: d, label: t(`enq.duration.${d}`) }))}
              />
            )}
          />
        </Col>
      </Row>
    </Card>
  );
}

export function NotesCard({ type }: { type: EnquiryType }) {
  const { t } = useTranslation();
  return (
    <Card size="small" title={t('enq.form.section_notes')} style={{ marginBottom: 16 }}>
      <Row gutter={16}>
        <Col xs={24} md={12}>
          <FormField
            name="quoteDeadlineAt"
            label={t('enq.field.quote_deadline')}
            extra={t('enq.form.deadline_help')}
            render={(field, invalid, id) => (
              <DateTimeInput
                id={id}
                value={field.value}
                onChange={field.onChange}
                invalid={invalid}
              />
            )}
          />
        </Col>
        <Col xs={24}>
          <FormField
            name="remarks"
            label={t(
              type === 'RFQ' || type === 'CONTRACT' ? 'enq.field.summary' : 'enq.field.remarks',
            )}
            render={(field, invalid, id) => (
              <Input.TextArea
                {...field}
                id={id}
                rows={3}
                maxLength={2000}
                showCount
                status={invalid ? 'error' : undefined}
              />
            )}
          />
        </Col>
        <Col xs={24}>
          <FormField
            name="internalRemarks"
            label={t('enq.field.internal_remarks')}
            extra={t('enq.form.internal_help')}
            render={(field, invalid, id) => (
              <Input.TextArea
                {...field}
                id={id}
                rows={2}
                maxLength={1000}
                showCount
                status={invalid ? 'error' : undefined}
              />
            )}
          />
        </Col>
      </Row>
    </Card>
  );
}
