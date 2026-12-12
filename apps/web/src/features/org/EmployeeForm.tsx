import { App, Input, Radio, Select } from 'antd';
import { idValue, selectProps, textProps } from './fields';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AppError, isAppError } from '@/api/problem';
import { Form, FormField, useZodForm } from '@/components/Form';
import { PhoneInput } from '@/components/PhoneInput';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import {
  orgKeys,
  useBranches,
  useDesignations,
  useRegions,
  useVerticals,
  useZones,
  type Employee,
} from './api';
import { formatPhone, withFieldErrors } from './formUtils';
import { employeeSchema, type EmployeeValues } from './schemas';
import { CancelButton, EmployeeSelect, toOptions } from './ui';
import { orgWrite, savedToast, ChangeNotice, useSubmitLabel } from './orgWrite';

const SCOPES = ['COMPANY', 'ZONE', 'REGION', 'BRANCH'] as const;

/** Employee create/edit form (US-M01-05): level derives from the designation; manager must not form a loop. */
export function EmployeeForm({
  item,
  onSaved,
  onSent,
  onCancel,
}: {
  item?: Employee;
  onSaved: (e: Employee) => void;
  /** A change request for a new employee was sent (MD / Director): nothing was created, close the form. */
  onSent?: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  const verticals = useVerticals();
  const zones = useZones({ pageSize: 100, isActive: true });
  const regions = useRegions({ pageSize: 100, isActive: true });
  const branches = useBranches({ pageSize: 100, isActive: true });
  const form = useZodForm(employeeSchema, {
    code: item?.code ?? '',
    name: item?.name ?? '',
    mobile: item ? formatPhone(item.mobile) : '',
    email: item?.email ?? '',
    verticalId: item?.verticalId ?? '',
    designationId: item?.designationId ?? '',
    scopeType: item?.scopeType ?? 'BRANCH',
    scopeId: item?.scopeId ?? null,
    homeBranchId: item?.homeBranchId ?? null,
    managerId: item?.managerId ?? null,
    backupId: item?.backupId ?? null,
    language: item?.language ?? 'EN',
    status: item ? (item.status === 'ON_LEAVE' ? 'ON_LEAVE' : 'ACTIVE') : undefined,
  });
  const verticalId = form.watch('verticalId');
  const scopeType = form.watch('scopeType');
  const designations = useDesignations({
    pageSize: 100,
    verticalId: verticalId || undefined,
    isActive: true,
  });
  const designationOptions = useMemo(
    () =>
      (designations.data?.data ?? []).map((d) => ({
        value: d.id,
        label: `${d.name} (${d.level.rank})`,
      })),
    [designations.data],
  );

  const sentRef = useRef(false);
  const save = useIdempotentMutation<EmployeeValues & { confirmWarnings?: boolean }, Employee>({
    mutationFn: async ({ confirmWarnings, ...v }, config) => {
      const national = parsePhoneNumberFromString(v.mobile, 'IN')?.nationalNumber ?? v.mobile;
      const scopeId = v.scopeType === 'COMPANY' ? null : (v.scopeId ?? null);
      const warn = confirmWarnings ? { confirmWarnings: true } : {};
      if (item) {
        const { data } = await orgWrite<Employee>(
          'patch',
          `/employees/${item.id}`,
          {
            name: v.name,
            mobile: national,
            email: v.email ? v.email : null,
            designationId: v.designationId,
            scopeType: v.scopeType,
            scopeId,
            homeBranchId: v.homeBranchId ?? null,
            managerId: v.managerId ?? null,
            backupId: v.backupId ?? null,
            language: v.language,
            ...(v.status ? { status: v.status } : {}),
            ...warn,
          },
          config,
        );
        return data;
      }
      sentRef.current = false;
      const { data, sent } = await orgWrite<Employee>(
        'post',
        '/employees',
        {
          ...(v.code ? { code: v.code } : {}),
          name: v.name,
          mobile: national,
          ...(v.email ? { email: v.email } : {}),
          verticalId: v.verticalId,
          designationId: v.designationId,
          scopeType: v.scopeType,
          ...(scopeId ? { scopeId } : {}),
          ...(v.homeBranchId ? { homeBranchId: v.homeBranchId } : {}),
          ...(v.managerId ? { managerId: v.managerId } : {}),
          ...(v.backupId ? { backupId: v.backupId } : {}),
          language: v.language,
          ...warn,
        },
        config,
      );
      sentRef.current = !!sent;
      return data;
    },
    invalidate: [orgKeys.all],
  });

  const confirmJunior = () =>
    new Promise<boolean>((resolve) =>
      modal.confirm({
        title: t('org.employee.confirm_junior_title'),
        content: t('org.employee.confirm_junior'),
        okText: t('org.action.yes'),
        cancelText: t('common.button.cancel'),
        onOk: () => resolve(true),
        onCancel: () => resolve(false),
      }),
    );

  return (
    <Form<EmployeeValues>
      name="employee"
      form={form}
      submitLabel={useSubmitLabel(t('common.button.save'))}
      extra={<CancelButton onCancel={onCancel} />}
      onSubmit={withFieldErrors(async (v) => {
        let saved: Employee;
        try {
          saved = await save.mutateAsync(v);
        } catch (e) {
          if (isAppError(e) && e.code === 'REPORTING_LOOP') {
            // Show the loop under the manager field, in the selected language (ATOL-204).
            throw new AppError({
              status: 422,
              code: 'VALIDATION_FAILED',
              requestId: e.requestId,
              fieldErrors: [{ field: 'managerId', code: 'REPORTING_LOOP', message: '' }],
            });
          }
          if (isAppError(e) && e.code === 'CONFIRMATION_REQUIRED') {
            if (!(await confirmJunior())) return;
            saved = await save.mutateAsync({ ...v, confirmWarnings: true });
          } else throw e;
        }
        savedToast(t('org.toast.saved'));
        if (saved) onSaved(saved);
        else if (sentRef.current) {
          form.reset();
          onSent?.();
        }
      })}
    >
      <ChangeNotice />
      <FormField<EmployeeValues> name="name" label={t('org.field.name')} />
      <FormField<EmployeeValues>
        name="mobile"
        label={t('org.employee.mobile')}
        render={(f, invalid, id) => (
          <PhoneInput
            id={id}
            value={f.value as string}
            onChange={f.onChange}
            onBlur={f.onBlur}
            status={invalid ? 'error' : undefined}
          />
        )}
      />
      <FormField<EmployeeValues>
        name="email"
        label={`${t('org.employee.email')} (${t('org.field.optional')})`}
        render={(f, invalid, id) => (
          <Input
            {...textProps(f)}
            id={id}
            inputMode="email"
            autoComplete="off"
            status={invalid ? 'error' : undefined}
          />
        )}
      />
      {!item && (
        <FormField<EmployeeValues>
          name="code"
          label={`${t('org.employee.code')} (${t('org.field.optional')})`}
          extra={t('org.employee.code_hint')}
          render={(f, invalid, id) => (
            <Input
              {...textProps(f)}
              id={id}
              status={invalid ? 'error' : undefined}
              onChange={(e) => f.onChange(e.target.value.toUpperCase())}
            />
          )}
        />
      )}
      <FormField<EmployeeValues>
        name="verticalId"
        label={t('org.employee.vertical')}
        render={(f, invalid, id) => (
          <Select
            id={id}
            {...selectProps(f)}
            disabled={!!item}
            status={invalid ? 'error' : undefined}
            options={toOptions(verticals.data)}
            loading={verticals.isPending}
            placeholder={t('org.field.choose')}
            onChange={(v) => {
              f.onChange(v);
              form.setValue('designationId', '');
            }}
          />
        )}
      />
      <FormField<EmployeeValues>
        name="designationId"
        label={t('org.employee.designation')}
        extra={t('org.employee.designation_hint')}
        render={(f, invalid, id) => (
          <Select
            id={id}
            {...selectProps(f)}
            showSearch
            optionFilterProp="label"
            status={invalid ? 'error' : undefined}
            options={designationOptions}
            loading={designations.isFetching}
            disabled={!verticalId}
            placeholder={
              verticalId ? t('org.field.choose') : t('org.employee.choose_vertical_first')
            }
          />
        )}
      />
      <FormField<EmployeeValues>
        name="scopeType"
        label={t('org.employee.scope')}
        render={(f, _invalid, id) => (
          <Radio.Group
            id={id}
            {...textProps(f)}
            optionType="button"
            buttonStyle="solid"
            onChange={(e) => {
              f.onChange(e.target.value);
              form.setValue('scopeId', null);
            }}
          >
            {SCOPES.map((s) => (
              <Radio.Button key={s} value={s}>
                {t(`org.scope.${s.toLowerCase()}`)}
              </Radio.Button>
            ))}
          </Radio.Group>
        )}
      />
      {scopeType !== 'COMPANY' && (
        <FormField<EmployeeValues>
          name="scopeId"
          label={t(`org.scope.pick_${scopeType.toLowerCase()}`)}
          render={(f, invalid, id) => (
            <Select
              id={id}
              {...selectProps(f)}
              value={f.value ?? undefined}
              showSearch
              optionFilterProp="label"
              status={invalid ? 'error' : undefined}
              options={
                scopeType === 'ZONE'
                  ? toOptions(zones.data?.data)
                  : scopeType === 'REGION'
                    ? toOptions(regions.data?.data)
                    : toOptions(branches.data?.data, true)
              }
              placeholder={t('org.field.choose')}
            />
          )}
        />
      )}
      {scopeType !== 'BRANCH' && (
        <FormField<EmployeeValues>
          name="homeBranchId"
          label={`${t('org.employee.home_branch')} (${t('org.field.optional')})`}
          render={(f, invalid, id) => (
            <Select
              id={id}
              {...selectProps(f)}
              value={f.value ?? undefined}
              allowClear
              showSearch
              optionFilterProp="label"
              status={invalid ? 'error' : undefined}
              options={toOptions(branches.data?.data, true)}
              placeholder={t('org.field.choose')}
            />
          )}
        />
      )}
      <FormField<EmployeeValues>
        name="managerId"
        label={`${t('org.employee.manager')} (${t('org.field.optional')})`}
        extra={t('org.employee.manager_hint')}
        render={(f, invalid, id) => (
          <EmployeeSelect
            id={id}
            value={idValue(f.value)}
            onChange={f.onChange}
            initial={item?.manager}
            excludeId={item?.id}
            status={invalid}
          />
        )}
      />
      <FormField<EmployeeValues>
        name="backupId"
        label={`${t('org.employee.backup')} (${t('org.field.optional')})`}
        render={(f, invalid, id) => (
          <EmployeeSelect
            id={id}
            value={idValue(f.value)}
            onChange={f.onChange}
            initial={item?.backup}
            excludeId={item?.id}
            status={invalid}
          />
        )}
      />
      <FormField<EmployeeValues>
        name="language"
        label={t('org.employee.language')}
        render={(f, _invalid, id) => (
          <Radio.Group id={id} {...textProps(f)} optionType="button" buttonStyle="solid">
            <Radio.Button value="EN">{t('common.language.en')}</Radio.Button>
            <Radio.Button value="HI">{t('common.language.hi')}</Radio.Button>
          </Radio.Group>
        )}
      />
      {item && item.status !== 'EXITED' && item.status !== 'INACTIVE' && (
        <FormField<EmployeeValues>
          name="status"
          label={t('org.field.status')}
          render={(f, _invalid, id) => (
            <Radio.Group id={id} {...textProps(f)} optionType="button" buttonStyle="solid">
              <Radio.Button value="ACTIVE">{t('status.employee.active')}</Radio.Button>
              <Radio.Button value="ON_LEAVE">{t('status.employee.on_leave')}</Radio.Button>
            </Radio.Group>
          )}
        />
      )}
    </Form>
  );
}
