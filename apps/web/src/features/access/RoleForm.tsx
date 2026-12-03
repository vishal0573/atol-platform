import { Input, Select } from 'antd';
import { selectProps, textProps } from '@/features/org/fields';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { Form, FormField, useZodForm } from '@/components/Form';
import { withFieldErrors } from '@/features/org/formUtils';
import { roleSchema, type RoleValues } from '@/features/org/schemas';
import { CancelButton } from '@/features/org/ui';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { accessKeys, DATA_SCOPES, type RoleSummary } from './api';

/** Create a role, or edit its name, description and data scope (code is fixed after creation). */
export function RoleForm({
  item,
  onSaved,
  onCancel,
}: {
  item?: RoleSummary;
  onSaved: (r: RoleSummary) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const form = useZodForm(roleSchema, {
    code: item?.code ?? '',
    name: item?.name ?? '',
    description: item?.description ?? '',
    dataScope: item?.dataScope ?? 'BRANCH',
  });
  const save = useIdempotentMutation<RoleValues, RoleSummary>({
    mutationFn: async (v, config) => {
      const { data } = item
        ? await api.patch<RoleSummary>(
            `/roles/${item.id}`,
            { name: v.name, description: v.description ?? '', dataScope: v.dataScope },
            config,
          )
        : await api.post<RoleSummary>('/roles', v, config);
      return data;
    },
    invalidate: [accessKeys.all],
  });
  return (
    <Form<RoleValues>
      name="role"
      form={form}
      submitLabel={t('common.button.save')}
      extra={<CancelButton onCancel={onCancel} />}
      onSubmit={withFieldErrors(async (v) => {
        const saved = await save.mutateAsync(v);
        notify.success(t('org.toast.saved'));
        onSaved(saved);
      })}
    >
      <FormField<RoleValues>
        name="code"
        label={t('org.field.code')}
        extra={item ? t('org.field.code_locked') : t('access.role.code_hint')}
        render={(f, invalid, id) => (
          <Input
            {...textProps(f)}
            id={id}
            disabled={!!item}
            status={invalid ? 'error' : undefined}
            onChange={(e) => f.onChange(e.target.value.toUpperCase())}
            maxLength={40}
          />
        )}
      />
      <FormField<RoleValues> name="name" label={t('org.field.name')} />
      <FormField<RoleValues>
        name="description"
        label={`${t('access.role.description')} (${t('org.field.optional')})`}
        render={(f, invalid, id) => (
          <Input.TextArea
            {...textProps(f)}
            id={id}
            rows={2}
            status={invalid ? 'error' : undefined}
          />
        )}
      />
      <FormField<RoleValues>
        name="dataScope"
        label={t('access.role.scope')}
        extra={t('access.role.scope_hint')}
        render={(f, invalid, id) => (
          <Select
            id={id}
            {...selectProps(f)}
            status={invalid ? 'error' : undefined}
            options={DATA_SCOPES.map((s) => ({
              value: s,
              label: t(`access.scope.${s.toLowerCase()}`),
            }))}
          />
        )}
      />
    </Form>
  );
}
