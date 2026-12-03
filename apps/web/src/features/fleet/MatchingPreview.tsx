import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Card, Checkbox, DatePicker, Flex, Space, Tag, Typography } from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { api } from '@/api/axios';
import { Form, FormField, useZodForm } from '@/components/Form';
import { QueryState } from '@/components/QueryState';
import { useAuthStore } from '@/stores/authStore';
import { pickerDateFormat } from '@/lib/dates';
import { LocationSelect, MasterTable, type MasterColumn } from '../masters/shared';
import { supplyKey, type VendorDetail, type VehicleRow } from '../supply/api';
import { BranchSelect, VehicleTypeSelect } from '../supply/ui';
import type { MatchRecipient, MatchResult } from './api';

const schema = z
  .object({
    fromLocationId: z.string().min(1, 'val.select_required'),
    toLocationId: z.string().min(1, 'val.select_required'),
    vehicleTypeId: z.string().min(1, 'val.select_required'),
    branchId: z.string().min(1, 'val.select_required'),
    date: z.string().optional(),
    approvedListOnly: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.fromLocationId && v.fromLocationId === v.toLocationId)
      ctx.addIssue({ code: 'custom', path: ['toLocationId'], message: 'val.same_value' });
  });
type Values = z.input<typeof schema>;

function VendorName({ id }: { id: string }) {
  const q = useQuery({
    queryKey: supplyKey('vendor-name', id),
    queryFn: async () => (await api.get<VendorDetail>(`/vendors/${id}`)).data.firm,
    staleTime: 5 * 60_000,
    meta: { silent: true },
  });
  return <>{q.data ?? (q.isError ? id.slice(0, 8) : '...')}</>;
}
function VehicleReg({ id }: { id: string }) {
  const q = useQuery({
    queryKey: supplyKey('vehicle-reg', id),
    queryFn: async () => (await api.get<VehicleRow>(`/vehicles/${id}`)).data.regNo,
    staleTime: 5 * 60_000,
    meta: { silent: true },
  });
  return <>{q.data ?? (q.isError ? id.slice(0, 8) : '...')}</>;
}

type Row = MatchRecipient & { id: string };

function ResultTable({ rows }: { rows: MatchRecipient[] }) {
  const { t } = useTranslation();
  const data: Row[] = rows.map((r, i) => ({ ...r, id: `${r.vendorId ?? r.vehicleId}-${i}` }));
  const who = (r: Row) =>
    r.vendorId ? (
      <VendorName id={r.vendorId} />
    ) : r.vehicleId ? (
      <VehicleReg id={r.vehicleId} />
    ) : null;
  const tags = (r: Row) => (
    <Space size={4} wrap>
      {r.reasons.map((x) => (
        <Tag key={x} style={{ marginInlineEnd: 0 }}>
          {t(`fleet.match.reason.${x}`, { defaultValue: x })}
        </Tag>
      ))}
      {r.approved && <Tag color="blue">{t('fleet.match.approved')}</Tag>}
      {r.preferred && <Tag color="gold">{t('fleet.match.preferred')}</Tag>}
    </Space>
  );
  const columns: MasterColumn<Row>[] = [
    {
      key: 'who',
      title: t('fleet.match.col.who'),
      priority: 1,
      render: (r) => <strong>{who(r)}</strong>,
    },
    {
      key: 'src',
      title: t('fleet.match.col.source'),
      priority: 1,
      render: (r) => t(`fleet.match.source.${r.source}`),
    },
    { key: 'why', title: t('fleet.match.col.why'), priority: 2, render: tags },
    { key: 'score', title: t('fleet.match.col.score'), priority: 3, render: (r) => r.score },
  ];
  return (
    <MasterTable
      rows={data}
      total={data.length}
      page={1}
      pageSize={Math.max(data.length, 10)}
      onPageChange={() => undefined}
      columns={columns}
      actionsTitle=""
      actions={() => null}
      renderCard={(r) => (
        <Flex vertical gap={4}>
          <Typography.Text strong>{who(r)}</Typography.Text>
          <Typography.Text type="secondary">{t(`fleet.match.source.${r.source}`)}</Typography.Text>
          {tags(r)}
        </Flex>
      )}
    />
  );
}

/** Dry-run of the matching engine (GET /matching/preview): who would hear about this requirement. */
export function MatchingPreview() {
  const { t } = useTranslation();
  const me = useAuthStore((s) => s.me);
  const [params, setParams] = useState<Values | null>(null);
  const form = useZodForm(schema, {
    fromLocationId: '',
    toLocationId: '',
    vehicleTypeId: '',
    branchId: me?.homeBranch?.id ?? '',
    date: dayjs().format('YYYY-MM-DD'),
    approvedListOnly: false,
  });
  const query = useQuery({
    queryKey: supplyKey('match-preview', params),
    enabled: !!params,
    queryFn: async () =>
      (
        await api.get<MatchResult>('/matching/preview', {
          params: {
            fromLocationId: params!.fromLocationId,
            toLocationId: params!.toLocationId,
            vehicleTypeId: params!.vehicleTypeId,
            branchId: params!.branchId,
            date: params!.date ? dayjs(params!.date).hour(10).toISOString() : undefined,
            approvedListOnly: params!.approvedListOnly || undefined,
          },
        })
      ).data,
  });

  return (
    <Card size="small" title={t('fleet.match.title')} data-testid="matching-preview">
      <Typography.Paragraph type="secondary">{t('fleet.match.intro')}</Typography.Paragraph>
      <Form
        form={form}
        onSubmit={(v) => setParams(v)}
        name="match-preview"
        guardUnsaved={false}
        submitLabel={t('fleet.match.run')}
      >
        <FormField<Values>
          name="fromLocationId"
          label={t('fleet.match.from')}
          render={(f, invalid, id) => (
            <LocationSelect
              id={id}
              value={f.value as string}
              onChange={(v) => f.onChange((v as string | undefined) ?? '')}
              onBlur={f.onBlur}
              invalid={invalid}
            />
          )}
        />
        <FormField<Values>
          name="toLocationId"
          label={t('fleet.match.to')}
          render={(f, invalid, id) => (
            <LocationSelect
              id={id}
              value={f.value as string}
              onChange={(v) => f.onChange((v as string | undefined) ?? '')}
              onBlur={f.onBlur}
              invalid={invalid}
            />
          )}
        />
        <FormField<Values>
          name="vehicleTypeId"
          label={t('supply.vehicle.field.type')}
          render={(f, invalid, id) => (
            <VehicleTypeSelect
              id={id}
              value={f.value as string}
              onChange={(v) => f.onChange((v as string) ?? '')}
              onBlur={f.onBlur}
              invalid={invalid}
            />
          )}
        />
        <FormField<Values>
          name="branchId"
          label={t('fleet.match.branch')}
          render={(f, invalid, id) => (
            <BranchSelect
              id={id}
              value={f.value as string}
              onChange={(v) => f.onChange(v ?? '')}
              onBlur={f.onBlur}
              invalid={invalid}
            />
          )}
        />
        <FormField<Values>
          name="date"
          label={t('fleet.match.date')}
          render={(f, invalid, id) => (
            <DatePicker
              id={id}
              format={pickerDateFormat}
              status={invalid ? 'error' : undefined}
              value={f.value ? dayjs(f.value as string) : null}
              onChange={(d) => f.onChange(d ? d.format('YYYY-MM-DD') : '')}
              onBlur={f.onBlur}
              style={{ width: '100%' }}
            />
          )}
        />
        <FormField<Values>
          name="approvedListOnly"
          label=""
          render={(f, _i, id) => (
            <Checkbox id={id} checked={!!f.value} onChange={(e) => f.onChange(e.target.checked)}>
              {t('fleet.match.approved_only')}
            </Checkbox>
          )}
        />
      </Form>
      {params && (
        <div style={{ marginTop: 16 }} aria-live="polite">
          <QueryState query={query} isEmpty={() => false}>
            {(d) => (
              <Flex vertical gap={12}>
                {d.warnings.includes('NO_VENDOR_MATCH') && (
                  <Alert type="warning" showIcon message={t('fleet.match.warn_none')} />
                )}
                {d.warnings.includes('RECIPIENT_LIMIT') && (
                  <Alert type="info" showIcon message={t('fleet.match.warn_limit')} />
                )}
                {d.recipients.length > 0 && (
                  <>
                    <Typography.Title level={5} style={{ margin: 0 }}>
                      {t('fleet.match.recipients', { count: d.recipients.length })}
                    </Typography.Title>
                    <ResultTable rows={d.recipients} />
                  </>
                )}
                {d.notIncluded.length > 0 && (
                  <>
                    <Typography.Title level={5} style={{ margin: 0 }}>
                      {t('fleet.match.not_included', { count: d.notIncluded.length })}
                    </Typography.Title>
                    <ResultTable rows={d.notIncluded} />
                  </>
                )}
                <Button onClick={() => setParams(null)}>{t('fleet.match.clear')}</Button>
              </Flex>
            )}
          </QueryState>
        </div>
      )}
    </Card>
  );
}
