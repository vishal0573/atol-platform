import { UnitInputNumber } from '@/components/UnitInputNumber';
import { Checkbox, Typography } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { notify } from '@/app/notify';
import { Form, FormField, useZodForm, vmsg } from '@/components/Form';
import { formatIndianNumber } from '@atol/shared';
import { toNumber, type Route } from './api';
import { RouteRecalculate } from './RouteRecalculate';
import { LocationSelect, applyConflictErrors, useMasterSave } from './shared';

export const routeSchema = z
  .object({
    originId: z.string().min(1, 'val.select_required'),
    destinationId: z.string().min(1, 'val.select_required'),
    stopLocationIds: z.array(z.string()).max(5, vmsg('val.max_items', { n: 5 })),
    createReturn: z.boolean(),
    distanceKm: z
      .number()
      .min(0, vmsg('val.min', { min: 0 }))
      .max(6000, vmsg('val.max', { max: 6000 }))
      .nullable()
      .optional(),
  })
  .superRefine((v, ctx) => {
    if (v.originId && v.originId === v.destinationId)
      ctx.addIssue({ code: 'custom', path: ['destinationId'], message: 'val.same_value' });
    if (v.stopLocationIds.some((s) => s === v.originId || s === v.destinationId))
      ctx.addIssue({ code: 'custom', path: ['stopLocationIds'], message: 'val.duplicate_in_file' });
  });
type Values = z.infer<typeof routeSchema>;

export function RouteForm({
  editing,
  onDone,
  setDirty,
}: {
  editing: Route | null;
  onDone: () => void;
  setDirty: (d: boolean) => void;
}) {
  const { t } = useTranslation();
  const save = useMasterSave();
  const initialStops = editing?.routeStops.map((s) => s.location.id) ?? [];
  const form = useZodForm(routeSchema, {
    originId: editing?.origin.id ?? '',
    destinationId: editing?.destination.id ?? '',
    stopLocationIds: initialStops,
    createReturn: false,
    distanceKm: toNumber(editing?.distanceKm),
  });
  // distance the server holds now: moves when "Recalculate" replaces it, so saving does not turn it into a manual value
  const baseline = useRef(toNumber(editing?.distanceKm));
  const [currentKm, setCurrentKm] = useState(baseline.current);
  useEffect(() => setDirty(form.formState.isDirty), [form.formState.isDirty, setDirty]);
  const seed = editing
    ? [editing.origin, editing.destination, ...editing.routeStops.map((s) => s.location)]
    : [];

  const onSubmit = async (v: z.output<typeof routeSchema>) => {
    try {
      if (editing) {
        const before = baseline.current;
        if (v.distanceKm != null && v.distanceKm !== before)
          await save('patch', `/routes/${editing.id}`, { distanceKm: v.distanceKm });
        if (JSON.stringify(v.stopLocationIds) !== JSON.stringify(initialStops))
          await save('put', `/routes/${editing.id}/stops`, { locationIds: v.stopLocationIds });
      } else {
        await save('post', '/routes', {
          originId: v.originId,
          destinationId: v.destinationId,
          stopLocationIds: v.stopLocationIds.length ? v.stopLocationIds : undefined,
          createReturn: v.createReturn || undefined,
          distanceKm: v.distanceKm ?? undefined,
        });
      }
      notify.success(t('masters.toast.saved'));
      onDone();
    } catch (e) {
      if (applyConflictErrors(form, e)) return;
      throw e;
    }
  };

  return (
    <Form
      form={form}
      onSubmit={onSubmit}
      name="route"
      guardUnsaved={false}
      submitLabel={t('common.button.save')}
      submittingLabel={t('masters.saving')}
    >
      <FormField<Values>
        name="originId"
        label={t('masters.route.field.origin')}
        render={(f, invalid, id) => (
          <LocationSelect
            id={id}
            ariaLabel={t('masters.route.field.origin')}
            value={f.value as string}
            onChange={(v) => f.onChange(v ?? '')}
            onBlur={f.onBlur}
            invalid={invalid}
            disabled={!!editing}
            seed={seed}
          />
        )}
      />
      <FormField<Values>
        name="destinationId"
        label={t('masters.route.field.destination')}
        render={(f, invalid, id) => (
          <LocationSelect
            id={id}
            ariaLabel={t('masters.route.field.destination')}
            value={f.value as string}
            onChange={(v) => f.onChange(v ?? '')}
            onBlur={f.onBlur}
            invalid={invalid}
            disabled={!!editing}
            seed={seed}
          />
        )}
      />
      <FormField<Values>
        name="stopLocationIds"
        label={t('masters.route.field.stops')}
        extra={t('masters.route.stops_hint')}
        render={(f, invalid, id) => (
          <LocationSelect
            id={id}
            multiple
            maxCount={5}
            value={f.value as string[]}
            onChange={(v) => f.onChange(v ?? [])}
            onBlur={f.onBlur}
            invalid={invalid}
            seed={seed}
          />
        )}
      />
      <FormField<Values>
        name="distanceKm"
        label={t('masters.route.field.distance')}
        extra={
          editing?.distanceSource
            ? t('masters.route.distance_source', {
                source: t(`masters.route.source.${editing.distanceSource.toLowerCase()}`, {
                  defaultValue: editing.distanceSource,
                }),
              })
            : t('masters.route.distance_hint')
        }
        render={(f, invalid, id) => (
          <UnitInputNumber
            id={id}
            value={f.value as number | null}
            onChange={f.onChange}
            onBlur={f.onBlur}
            status={invalid ? 'error' : undefined}
            min={0}
            max={6000}
            step={1}
            precision={1}
            unit={t('masters.unit.km')}
            inputMode="decimal"
            style={{ width: '100%' }}
          />
        )}
      />
      {!editing && (
        <FormField<Values>
          name="createReturn"
          label=""
          render={(f) => (
            <Checkbox checked={!!f.value} onChange={(e) => f.onChange(e.target.checked)}>
              {t('masters.route.create_return')}
            </Checkbox>
          )}
        />
      )}
      {editing && (
        <RouteRecalculate
          routeId={editing.id}
          onUpdated={(km) => {
            baseline.current = km;
            setCurrentKm(km);
            form.resetField('distanceKm', { defaultValue: km });
          }}
        />
      )}
      {editing && currentKm != null && (
        <Typography.Paragraph type="secondary">
          {t('masters.route.current_distance', {
            km: formatIndianNumber(currentKm ?? 0),
          })}
        </Typography.Paragraph>
      )}
    </Form>
  );
}
