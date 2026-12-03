import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Card, Checkbox, Col, Flex, Row, Typography } from 'antd';
import { useRef, useState } from 'react';
import { useFieldArray, useFormContext } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { Form, FormField, useZodForm } from '@/components/Form';
import { QueryState } from '@/components/QueryState';
import { routeLabel, supplyKey, useSupplySave, type RouteOption, type VendorRouteRow } from './api';
import { applySupplyErrors, messageText } from './forms';
import { BranchSelect, RouteSelect, VehicleTypeSelect } from './ui';

const rowSchema = z.object({
  routeId: z.string().optional(),
  originRegionId: z.string().optional(),
  destRegionId: z.string().optional(),
  label: z.string(),
  vehicleTypeIds: z.array(z.string()),
  approvedBranchId: z.string().optional(),
  isPreferred: z.boolean(),
  /** Only for rows added in this session: also map the return route. */
  withReturn: z.boolean(),
  isNew: z.boolean(),
  returnRouteId: z.string().optional(),
});
export const routesSchema = z
  .object({ routes: z.array(rowSchema).max(200, 'val.max_items') })
  .superRefine((v, ctx) => {
    const seen = new Set<string>();
    v.routes.forEach((r, i) => {
      const key = `${r.routeId ?? ''}|${r.originRegionId ?? ''}|${r.destRegionId ?? ''}`;
      if (!r.routeId && !r.originRegionId && !r.destRegionId)
        ctx.addIssue({
          code: 'custom',
          path: ['routes', i, 'routeId'],
          message: 'val.route_required',
        });
      else if (seen.has(key))
        ctx.addIssue({
          code: 'custom',
          path: ['routes', i, 'routeId'],
          message: 'val.duplicate_in_file',
        });
      seen.add(key);
    });
  });
type Values = z.input<typeof routesSchema>;
type Row = Values['routes'][number];

const rowLabel = (r: VendorRouteRow): string =>
  r.route
    ? routeLabel(r.route)
    : [r.originRegion?.name, r.destRegion?.name].map((x) => x ?? '*').join(' → ');

const toRow = (r: VendorRouteRow): Row => ({
  routeId: r.routeId ?? undefined,
  originRegionId: r.originRegionId ?? undefined,
  destRegionId: r.destRegionId ?? undefined,
  label: rowLabel(r),
  vehicleTypeIds: r.vehicleTypeIds,
  approvedBranchId: r.approvedBranchId ?? '',
  isPreferred: r.isPreferred,
  withReturn: false,
  isNew: false,
});

function RowErrors({ index }: { index: number }) {
  const {
    formState: { errors },
  } = useFormContext<Values>();
  const row = errors.routes?.[index];
  if (!row) return null;
  const msgs = Object.entries(row)
    .map(([k, e]) => ({ k, m: messageText((e as { message?: string } | undefined)?.message) }))
    .filter((x) => x.m && !['vehicleTypeIds', 'approvedBranchId'].includes(x.k));
  if (msgs.length === 0) return null;
  return (
    <Alert
      type="error"
      showIcon
      role="alert"
      style={{ marginBottom: 8 }}
      message={msgs.map((x) => x.m).join(' ')}
    />
  );
}

function Editor({ vendorId, rows }: { vendorId: string; rows: VendorRouteRow[] }) {
  const { t } = useTranslation();
  const save = useSupplySave();
  const known = useRef(new Map<string, RouteOption>());
  const form = useZodForm(routesSchema, { routes: rows.map(toRow) });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: 'routes' });
  const [pick, setPick] = useState<string[]>([]);
  const [pickTypes, setPickTypes] = useState<string[]>([]);
  const [pickReturn, setPickReturn] = useState(true);
  const labels = useRef(new Map<string, string>());

  const addPicked = () => {
    const existing = new Set(form.getValues('routes').map((r) => r.routeId));
    pick
      .filter((id) => !existing.has(id))
      .forEach((id) =>
        append({
          routeId: id,
          label: labels.current.get(id) ?? id,
          vehicleTypeIds: pickTypes,
          approvedBranchId: '',
          isPreferred: false,
          withReturn: pickReturn,
          isNew: true,
          returnRouteId: known.current.get(id)?.returnRouteId ?? undefined,
        }),
      );
    setPick([]);
  };

  const onSubmit = async (v: z.output<typeof routesSchema>) => {
    const ids = new Set(v.routes.map((r) => r.routeId).filter(Boolean));
    const body = {
      routes: v.routes.map((r) => ({
        routeId: r.routeId || undefined,
        originRegionId: r.originRegionId || undefined,
        destRegionId: r.destRegionId || undefined,
        vehicleTypeIds: r.vehicleTypeIds,
        approvedBranchId: r.approvedBranchId || undefined,
        isPreferred: r.isPreferred,
        // the return route may already be a row of its own: asking for it again would be a duplicate
        withReturn: r.isNew && r.withReturn && !(r.returnRouteId && ids.has(r.returnRouteId)),
      })),
    };
    try {
      await save('put', `/vendors/${vendorId}/routes`, body);
      notify.success(t('supply.toast.routes_saved', { count: v.routes.length }));
    } catch (e) {
      if (applySupplyErrors(form, e)) return;
      throw e;
    }
  };

  return (
    <Form
      form={form}
      onSubmit={onSubmit}
      name="vendor-routes"
      guardUnsaved={false}
      submitLabel={t('supply.routes.save')}
      submittingLabel={t('supply.saving')}
    >
      <Card size="small" title={t('supply.routes.bulk_title')} style={{ marginBottom: 16 }}>
        <Flex vertical gap={8}>
          <RouteSelect
            multiple
            value={pick}
            onChange={(v) => setPick((v as string[]) ?? [])}
            seed={[]}
            onRoutes={(rs) =>
              rs.forEach((r) => {
                known.current.set(r.id, r);
                labels.current.set(r.id, routeLabel(r));
              })
            }
            placeholder={t('supply.routes.bulk_placeholder')}
          />
          <VehicleTypeSelect
            multiple
            value={pickTypes}
            onChange={(v) => setPickTypes((v as string[]) ?? [])}
            placeholder={t('supply.routes.all_types')}
          />
          <Checkbox checked={pickReturn} onChange={(e) => setPickReturn(e.target.checked)}>
            {t('supply.routes.with_return')}
          </Checkbox>
          <Button icon={<PlusOutlined />} disabled={pick.length === 0} onClick={addPicked}>
            {t('supply.routes.add_selected', { count: pick.length })}
          </Button>
        </Flex>
      </Card>

      {fields.length === 0 && (
        <Alert
          type="info"
          showIcon
          message={t('supply.routes.none')}
          style={{ marginBottom: 16 }}
        />
      )}
      <Flex vertical gap={8} style={{ marginBottom: 16 }}>
        {fields.map((f, i) => (
          <Card
            key={f.id}
            size="small"
            data-testid="route-row"
            title={
              <span style={{ overflowWrap: 'anywhere', whiteSpace: 'normal' }}>{f.label}</span>
            }
            extra={
              <Button
                type="text"
                danger
                icon={<DeleteOutlined />}
                aria-label={t('supply.routes.remove', { route: f.label })}
                onClick={() => remove(i)}
              />
            }
          >
            <RowErrors index={i} />
            <Row gutter={16}>
              <Col xs={24} md={14}>
                <FormField<Values>
                  name={`routes.${i}.vehicleTypeIds`}
                  label={t('supply.routes.vehicle_types')}
                  extra={t('supply.routes.vehicle_types_hint')}
                  render={(fld, invalid, id) => (
                    <VehicleTypeSelect
                      multiple
                      id={id}
                      value={fld.value as string[]}
                      onChange={(v) => fld.onChange((v as string[]) ?? [])}
                      onBlur={fld.onBlur}
                      invalid={invalid}
                      placeholder={t('supply.routes.all_types')}
                    />
                  )}
                />
              </Col>
              <Col xs={24} md={10}>
                <FormField<Values>
                  name={`routes.${i}.approvedBranchId`}
                  label={t('supply.routes.approved_branch')}
                  render={(fld, invalid, id) => (
                    <BranchSelect
                      id={id}
                      value={fld.value as string}
                      onChange={(v) => fld.onChange(v ?? '')}
                      onBlur={fld.onBlur}
                      invalid={invalid}
                    />
                  )}
                />
              </Col>
            </Row>
            <Flex gap={16} wrap>
              <FormField<Values>
                name={`routes.${i}.isPreferred`}
                label=""
                render={(fld, _i, id) => (
                  <Checkbox
                    id={id}
                    checked={!!fld.value}
                    onChange={(e) => fld.onChange(e.target.checked)}
                  >
                    {t('supply.routes.preferred')}
                  </Checkbox>
                )}
              />
              {f.isNew && (
                <FormField<Values>
                  name={`routes.${i}.withReturn`}
                  label=""
                  render={(fld, _i, id) => (
                    <Checkbox
                      id={id}
                      checked={!!fld.value}
                      onChange={(e) => fld.onChange(e.target.checked)}
                    >
                      {t('supply.routes.with_return')}
                    </Checkbox>
                  )}
                />
              )}
            </Flex>
          </Card>
        ))}
      </Flex>
    </Form>
  );
}

/** Route / region mapping of a vendor: edit all rows, then one bulk PUT (return route optional). */
export function RoutesPanel({ vendorId, canManage }: { vendorId: string; canManage: boolean }) {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: supplyKey('vendor-routes', vendorId),
    queryFn: async () =>
      (await api.get<{ data: VendorRouteRow[] }>(`/vendors/${vendorId}/routes`)).data,
  });
  return (
    <QueryState query={query} isEmpty={() => false}>
      {(d) =>
        canManage ? (
          // re-mount after a save so the rows reflect what the server stored
          <Editor
            key={d.data.map((r) => r.id + r.isPreferred + r.vehicleTypeIds.join()).join('|')}
            vendorId={vendorId}
            rows={d.data}
          />
        ) : d.data.length === 0 ? (
          <Alert type="info" showIcon message={t('supply.routes.none')} />
        ) : (
          <Flex vertical gap={8}>
            {d.data.map((r) => (
              <Card key={r.id} size="small">
                <Typography.Text strong>{rowLabel(r)}</Typography.Text>
              </Card>
            ))}
          </Flex>
        )
      }
    </QueryState>
  );
}
