import { Input, Select } from 'antd';
import { useRef } from 'react';
import { selectProps, textProps } from '@/features/org/fields';
import { useTranslation } from 'react-i18next';
import { Form, FormField, useZodForm } from '@/components/Form';
import { withFieldErrors } from '@/features/org/formUtils';
import { ChangeNotice, orgWrite, savedToast, useSubmitLabel } from '@/features/org/orgWrite';
import { roleSchema, type RoleValues } from '@/features/org/schemas';
import { CancelButton } from '@/features/org/ui';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { accessKeys, DATA_SCOPES, type RoleSummary } from './api';

/** Create a role, or edit its name, description and data scope (code is fixed after creation). */
export function RoleForm({
  item,
  onSaved,
  onSent,
  onCancel,
}: {
  item?: RoleSummary;
  onSaved: (r: RoleSummary) => void;
  /** An MD / Director sent the change for approval: nothing was saved, so close the form. */
  onSent?: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const form = useZodForm(roleSchema, {
    code: item?.code ?? '',
    name: item?.name ?? '',
    description: item?.description ?? '',
    dataScope: item?.dataScope ?? 'BRANCH',
  });
  const sentRef = useRef(false);
  const save = useIdempotentMutation<RoleValues, RoleSummary | undefined>({
    mutationFn: async (v, config) => {
      // MD / Director: `orgWrite` asks for a reason and sends a change request instead of saving
      const { data, sent } = item
        ? await orgWrite<RoleSummary>(
            'patch',
            `/roles/${item.id}`,
            { name: v.name, description: v.description ?? '', dataScope: v.dataScope },
            config,
          )
        : await orgWrite<RoleSummary>('post', '/roles', v, config);
      sentRef.current = !!sent;
      return data;
    },
    invalidate: [accessKeys.all],
  });
  return (
    <Form<RoleValues>
      name="role"
      form={form}
      submitLabel={useSubmitLabel(t('common.button.save'), 'access.roles')}
      extra={<CancelButton onCancel={onCancel} />}
      onSubmit={withFieldErrors(async (v) => {
        sentRef.current = false;
        const saved = await save.mutateAsync(v);
        savedToast(t('org.toast.saved'), 'access.roles');
        if (saved) onSaved(saved);
        else if (sentRef.current) onSent?.();
      })}
    >
      <ChangeNotice code="access.roles" />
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
