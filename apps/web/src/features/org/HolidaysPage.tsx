import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { selectProps, textProps } from './fields';
import { PageContainer } from '@ant-design/pro-components';
import { Button, DatePicker, Popconfirm, Radio, Select } from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { handleApiError } from '@/api/errorHandler';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { Form, FormField, useZodForm } from '@/components/Form';
import { FormDrawer } from '@/components/FormDrawer';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { ListToolbar } from '@/components/ListToolbar';
import { useListParams } from '@/hooks/useListParams';
import { usePermission } from '@/hooks/usePermission';
import { formatDate, pickerDateFormat } from '@/lib/dates';
import { orgKeys, useBranches, useHolidays, useZones, type Holiday } from './api';
import { withFieldErrors } from './formUtils';
import { holidaySchema, type HolidayValues } from './schemas';
import { CancelButton, toOptions } from './ui';
import { orgWrite, savedToast, ChangeNotice, useSubmitLabel, OrgChangeHost } from './orgWrite';

const fmtDate = (d: string) => formatDate(d.slice(0, 10));
const thisYear = dayjs().year();

/** W-MST-06 (holidays half): company, zone and branch holidays feeding the working-hours calendar. */
export default function HolidaysPage() {
  const { t } = useTranslation();
  const canManage = usePermission('org.manage');
  const lp = useListParams({ year: String(thisYear) });
  const query = useHolidays({
    page: lp.page,
    pageSize: lp.pageSize,
    year: lp.filters.year,
    scope: lp.filters.scope,
    isActive: undefined,
  });
  const [adding, setAdding] = useState(false);
  const remove = useIdempotentMutation<string>({
    mutationFn: (id, config) => orgWrite('delete', `/holidays/${id}`, config),
    invalidate: [orgKeys.all],
    onSuccess: () => savedToast(t('org.toast.removed')),
  });

  const years = [thisYear - 1, thisYear, thisYear + 1].map((y) => ({
    value: String(y),
    label: String(y),
  }));
  const columns: AdminColumn<Holiday>[] = [
    { key: 'date', title: t('org.holiday.date'), card: 'title', render: (h) => fmtDate(h.date) },
    { key: 'name', title: t('org.field.name'), render: (h) => h.name },
    {
      key: 'scope',
      title: t('org.holiday.scope'),
      render: (h) =>
        h.branch
          ? `${t('org.holiday.scope_branch')}: ${h.branch.name}`
          : h.zone
            ? `${t('org.holiday.scope_zone')}: ${h.zone.name}`
            : t('org.holiday.scope_company'),
    },
    {
      key: 'actions',
      title: t('org.field.actions'),
      card: 'actions',
      render: (h) =>
        canManage && (
          <Popconfirm
            title={t('org.holiday.confirm_remove', { name: h.name })}
            okText={t('org.action.yes')}
            cancelText={t('common.button.cancel')}
            onConfirm={() => remove.mutateAsync(h.id).catch((e) => handleApiError(e))}
          >
            <Button size="small" type="link" danger icon={<DeleteOutlined />}>
              {t('org.action.remove')}
            </Button>
          </Popconfirm>
        ),
    },
  ];

  return (
    <PageContainer title={t('org.holiday.title')}>
      <ListToolbar
        action={
          canManage ? (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setAdding(true)}>
              {t('org.holiday.add')}
            </Button>
          ) : undefined
        }
      >
        <Select
          value={lp.filters.year}
          onChange={(v) => lp.setFilter('year', v)}
          options={years}
          aria-label={t('org.holiday.year')}
          style={{ width: 110 }}
        />
        <Select
          allowClear
          value={lp.filters.scope}
          onChange={(v) => lp.setFilter('scope', v)}
          placeholder={t('org.holiday.scope')}
          aria-label={t('org.holiday.scope')}
          options={[
            { value: 'company', label: t('org.holiday.scope_company') },
            { value: 'zone', label: t('org.holiday.scope_zone') },
            { value: 'branch', label: t('org.holiday.scope_branch') },
          ]}
          style={{ width: 170 }}
        />
      </ListToolbar>
      <AdminTable
        ariaLabel={t('org.holiday.title')}
        query={query}
        columns={columns}
        rowKey={(h) => h.id}
        page={lp.page}
        pageSize={lp.pageSize}
        onPageChange={lp.onPageChange}
        empty={{
          filtered: !!lp.filters.scope,
          onClearFilters: lp.clear,
          title: lp.filters.scope ? undefined : t('org.holiday.empty'),
          action:
            !lp.filters.scope && canManage ? (
              <Button type="primary" onClick={() => setAdding(true)}>
                {t('org.holiday.add')}
              </Button>
            ) : undefined,
        }}
      />
      <FormDrawer open={adding} title={t('org.holiday.add')} onClose={() => setAdding(false)}>
        <HolidayForm onDone={() => setAdding(false)} onCancel={() => setAdding(false)} />
      </FormDrawer>
      <OrgChangeHost />
    </PageContainer>
  );
}

function HolidayForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const { t } = useTranslation();
  const zones = useZones({ pageSize: 100, isActive: true });
  const branches = useBranches({ pageSize: 100, isActive: true });
  const form = useZodForm(holidaySchema, {
    date: '',
    name: '',
    scope: 'company',
    zoneId: null,
    branchId: null,
  });
  const scope = form.watch('scope');
  const save = useIdempotentMutation<HolidayValues>({
    mutationFn: (v, config) =>
      orgWrite(
        'post',
        '/holidays',
        {
          date: v.date,
          name: v.name,
          ...(v.scope === 'zone' ? { zoneId: v.zoneId } : {}),
          ...(v.scope === 'branch' ? { branchId: v.branchId } : {}),
        },
        config,
      ),
    invalidate: [orgKeys.all],
  });
  return (
    <Form<HolidayValues>
      name="holiday"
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
      <FormField<HolidayValues>
        name="date"
        label={t('org.holiday.date')}
        render={(f, invalid, id) => (
          <DatePicker
            id={id}
            format={pickerDateFormat}
            status={invalid ? 'error' : undefined}
            value={f.value ? dayjs(f.value) : null}
            onChange={(d) => f.onChange(d ? d.format('YYYY-MM-DD') : '')}
            onBlur={f.onBlur}
            style={{ width: '100%' }}
          />
        )}
      />
      <FormField<HolidayValues> name="name" label={t('org.field.name')} />
      <FormField<HolidayValues>
        name="scope"
        label={t('org.holiday.applies_to')}
        render={(f, _invalid, id) => (
          <Radio.Group id={id} {...textProps(f)} optionType="button" buttonStyle="solid">
            <Radio.Button value="company">{t('org.holiday.scope_company')}</Radio.Button>
            <Radio.Button value="zone">{t('org.holiday.scope_zone')}</Radio.Button>
            <Radio.Button value="branch">{t('org.holiday.scope_branch')}</Radio.Button>
          </Radio.Group>
        )}
      />
      {scope === 'zone' && (
        <FormField<HolidayValues>
          name="zoneId"
          label={t('org.field.zone')}
          render={(f, invalid, id) => (
            <Select
              id={id}
              {...selectProps(f)}
              value={f.value ?? undefined}
              status={invalid ? 'error' : undefined}
              options={toOptions(zones.data?.data)}
              loading={zones.isPending}
              placeholder={t('org.field.choose')}
            />
          )}
        />
      )}
      {scope === 'branch' && (
        <FormField<HolidayValues>
          name="branchId"
          label={t('org.field.branch')}
          render={(f, invalid, id) => (
            <Select
              id={id}
              {...selectProps(f)}
              value={f.value ?? undefined}
              showSearch
              optionFilterProp="label"
              status={invalid ? 'error' : undefined}
              options={toOptions(branches.data?.data, true)}
              loading={branches.isPending}
              placeholder={t('org.field.choose')}
            />
          )}
        />
      )}
    </Form>
  );
}
