import { Input, Select } from 'antd';
import { idValue, selectProps, textProps } from './fields';
import { useTranslation } from 'react-i18next';
import { Form, FormField, useZodForm } from '@/components/Form';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { orgKeys, useRegions, useZones, type Branch, type Region, type Zone } from './api';
import { withFieldErrors } from './formUtils';
import { LocationSelect } from './LocationSelect';
import {
  branchSchema,
  regionSchema,
  zoneSchema,
  type BranchValues,
  type RegionValues,
  type ZoneValues,
} from './schemas';
import { CancelButton, EmployeeSelect, toOptions } from './ui';
import { orgWrite, savedToast, ChangeNotice, useSubmitLabel } from './orgWrite';

const compact = <T extends Record<string, unknown>>(o: T): Partial<T> =>
  Object.fromEntries(
    Object.entries(o).filter(([, v]) => v !== undefined && v !== ''),
  ) as Partial<T>;

interface FormProps<R> {
  item?: R;
  onDone: () => void;
  onCancel: () => void;
}

export function ZoneForm({ item, onDone, onCancel }: FormProps<Zone>) {
  const { t } = useTranslation();
  const form = useZodForm(zoneSchema, {
    code: item?.code ?? '',
    name: item?.name ?? '',
    headEmployeeId: item?.headEmployeeId ?? null,
  });
  const save = useIdempotentMutation<ZoneValues>({
    mutationFn: async (v, config) =>
      item
        ? orgWrite(
            'patch',
            `/zones/${item.id}`,
            { name: v.name, headEmployeeId: v.headEmployeeId ?? null },
            config,
          )
        : orgWrite(
            'post',
            '/zones',
            compact({ ...v, headEmployeeId: v.headEmployeeId ?? undefined }),
            config,
          ),
    invalidate: [orgKeys.all],
  });
  return (
    <Form<ZoneValues>
      name="zone"
      form={form}
      submitLabel={useSubmitLabel(t('common.button.save'))}
      extra={<CancelButton onCancel={onCancel} />}
      onSubmit={withFieldErrors(async (v) => {
        await save.mutateAsync(v);
        savedToast(t('org.toast.saved'));
        onDone();
      })}
    >
      <ChangeNotice />
      <FormField<ZoneValues>
        name="code"
        label={t('org.field.code')}
        extra={item ? t('org.field.code_locked') : t('org.field.code_hint')}
        render={(f, invalid, id) => (
          <Input
            {...textProps(f)}
            id={id}
            disabled={!!item}
            status={invalid ? 'error' : undefined}
            onChange={(e) => f.onChange(e.target.value.toUpperCase())}
            maxLength={10}
          />
        )}
      />
      <FormField<ZoneValues> name="name" label={t('org.field.name')} />
      <FormField<ZoneValues>
        name="headEmployeeId"
        label={t('org.zone.head')}
        extra={t('org.zone.head_hint')}
        render={(f, invalid, id) => (
          <EmployeeSelect
            id={id}
            value={idValue(f.value)}
            onChange={f.onChange}
            initial={item?.headEmployee}
            status={invalid}
          />
        )}
      />
    </Form>
  );
}

export function RegionForm({ item, onDone, onCancel }: FormProps<Region>) {
  const { t } = useTranslation();
  const zones = useZones({ pageSize: 100, isActive: true });
  const form = useZodForm(regionSchema, {
    code: item?.code ?? '',
    name: item?.name ?? '',
    zoneId: item?.zoneId ?? '',
    managerEmployeeId: item?.managerEmployeeId ?? null,
  });
  const save = useIdempotentMutation<RegionValues>({
    mutationFn: async (v, config) =>
      item
        ? orgWrite(
            'patch',
            `/regions/${item.id}`,
            { name: v.name, zoneId: v.zoneId, managerEmployeeId: v.managerEmployeeId ?? null },
            config,
          )
        : orgWrite(
            'post',
            '/regions',
            compact({ ...v, managerEmployeeId: v.managerEmployeeId ?? undefined }),
            config,
          ),
    invalidate: [orgKeys.all],
  });
  return (
    <Form<RegionValues>
      name="region"
      form={form}
      submitLabel={useSubmitLabel(t('common.button.save'))}
      extra={<CancelButton onCancel={onCancel} />}
      onSubmit={withFieldErrors(async (v) => {
        await save.mutateAsync(v);
        savedToast(t('org.toast.saved'));
        onDone();
      })}
    >
      <ChangeNotice />
      <FormField<RegionValues>
        name="code"
        label={t('org.field.code')}
        extra={item ? t('org.field.code_locked') : t('org.field.code_hint')}
        render={(f, invalid, id) => (
          <Input
            {...textProps(f)}
            id={id}
            disabled={!!item}
            status={invalid ? 'error' : undefined}
            onChange={(e) => f.onChange(e.target.value.toUpperCase())}
            maxLength={10}
          />
        )}
      />
      <FormField<RegionValues> name="name" label={t('org.field.name')} />
      <FormField<RegionValues>
        name="zoneId"
        label={t('org.field.zone')}
        extra={item ? t('org.region.move_hint') : undefined}
        render={(f, invalid, id) => (
          <Select
            {...selectProps(f)}
            id={id}
            showSearch
            optionFilterProp="label"
            status={invalid ? 'error' : undefined}
            loading={zones.isPending}
            options={toOptions(zones.data?.data)}
            placeholder={t('org.field.choose')}
          />
        )}
      />
      <FormField<RegionValues>
        name="managerEmployeeId"
        label={t('org.region.manager')}
        render={(f, invalid, id) => (
          <EmployeeSelect
            id={id}
            value={idValue(f.value)}
            onChange={f.onChange}
            initial={item?.managerEmployee}
            status={invalid}
          />
        )}
      />
    </Form>
  );
}

export function BranchForm({ item, onDone, onCancel }: FormProps<Branch>) {
  const { t } = useTranslation();
  const regions = useRegions({ pageSize: 100, isActive: true });
  const form = useZodForm(branchSchema, {
    code: item?.code ?? '',
    name: item?.name ?? '',
    regionId: item?.regionId ?? '',
    locationId: item?.locationId ?? null,
    address: item?.address ?? '',
    phones: item?.phones ?? [],
    managerEmployeeId: item?.managerEmployeeId ?? null,
  });
  const save = useIdempotentMutation<BranchValues>({
    mutationFn: async (v, config) => {
      const body = {
        name: v.name,
        regionId: v.regionId,
        locationId: v.locationId ?? null,
        address: v.address || null,
        phones: v.phones,
        managerEmployeeId: v.managerEmployeeId ?? null,
      };
      return item
        ? orgWrite('patch', `/branches/${item.id}`, body, config)
        : orgWrite(
            'post',
            '/branches',
            compact({
              ...body,
              code: v.code,
              locationId: v.locationId ?? undefined,
              address: v.address || undefined,
              managerEmployeeId: v.managerEmployeeId ?? undefined,
            }),
            config,
          );
    },
    invalidate: [orgKeys.all],
  });
  return (
    <Form<BranchValues>
      name="branch"
      form={form}
      submitLabel={useSubmitLabel(t('common.button.save'))}
      extra={<CancelButton onCancel={onCancel} />}
      onSubmit={withFieldErrors(async (v) => {
        await save.mutateAsync(v);
        savedToast(t('org.toast.saved'));
        onDone();
      })}
    >
      <ChangeNotice />
      <FormField<BranchValues>
        name="code"
        label={t('org.field.code')}
        extra={item ? t('org.field.code_locked') : t('org.field.code_hint')}
        render={(f, invalid, id) => (
          <Input
            {...textProps(f)}
            id={id}
            disabled={!!item}
            status={invalid ? 'error' : undefined}
            onChange={(e) => f.onChange(e.target.value.toUpperCase())}
            maxLength={12}
          />
        )}
      />
      <FormField<BranchValues> name="name" label={t('org.field.name')} />
      <FormField<BranchValues>
        name="regionId"
        label={t('org.field.region')}
        extra={t('org.branch.zone_derived')}
        render={(f, invalid, id) => (
          <Select
            {...selectProps(f)}
            id={id}
            showSearch
            optionFilterProp="label"
            status={invalid ? 'error' : undefined}
            loading={regions.isPending}
            options={(regions.data?.data ?? []).map((r) => ({
              value: r.id,
              label: `${r.name} (${r.zone.name})`,
            }))}
            placeholder={t('org.field.choose')}
          />
        )}
      />
      <FormField<BranchValues>
        name="locationId"
        label={t('org.branch.city')}
        render={(f, invalid, id) => (
          <LocationSelect
            id={id}
            value={idValue(f.value)}
            onChange={f.onChange}
            status={invalid}
            initial={item?.location}
          />
        )}
      />
      <FormField<BranchValues>
        name="address"
        label={t('org.branch.address')}
        render={(f, invalid, id) => (
          <Input.TextArea
            {...textProps(f)}
            id={id}
            rows={2}
            status={invalid ? 'error' : undefined}
          />
        )}
      />
      <FormField<BranchValues>
        name="phones"
        label={t('org.branch.phones')}
        extra={t('org.branch.phones_hint')}
        render={(f, invalid, id) => (
          <Select
            id={id}
            mode="tags"
            open={false}
            tokenSeparators={[',', ' ']}
            value={idValue(f.value)}
            onChange={f.onChange}
            onBlur={f.onBlur}
            status={invalid ? 'error' : undefined}
            suffixIcon={null}
            placeholder={t('org.branch.phones_placeholder')}
          />
        )}
      />
      <FormField<BranchValues>
        name="managerEmployeeId"
        label={t('org.branch.manager')}
        render={(f, invalid, id) => (
          <EmployeeSelect
            id={id}
            value={idValue(f.value)}
            onChange={f.onChange}
            initial={item?.managerEmployee}
            status={invalid}
          />
        )}
      />
    </Form>
  );
}
