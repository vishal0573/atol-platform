import { PlusOutlined } from '@ant-design/icons';
import { idValue, textProps } from './fields';
import { Button, Card, DatePicker, Flex, Popconfirm, Input } from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/axios';
import { handleApiError } from '@/api/errorHandler';
import { notify } from '@/app/notify';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { Form, FormField, useZodForm } from '@/components/Form';
import { FormDrawer } from '@/components/FormDrawer';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { usePermission } from '@/hooks/usePermission';
import { useAuthStore } from '@/stores/authStore';
import { formatDate, pickerDateFormat } from '@/lib/dates';
import { orgKeys, useDelegations, type Delegation, type Employee } from './api';
import { withFieldErrors } from './formUtils';
import { delegationSchema, type DelegationValues } from './schemas';
import { ActiveChip, CancelButton, EmployeeSelect } from './ui';

const fmt = formatDate;

/** Leave delegates with date ranges (US-M01-10). Branch managers with employees.delegate may set them. */
export function DelegationsPanel({ employee }: { employee: Employee }) {
  const { t } = useTranslation();
  const query = useDelegations(employee.id);
  const meEmployeeId = useAuthStore((s) => s.me)?.id;
  const canSet =
    usePermission(['employees.manage', 'employees.delegate']) || meEmployeeId === employee.id;
  const [adding, setAdding] = useState(false);
  const end = useIdempotentMutation<string>({
    mutationFn: (delegationId, config) =>
      api.delete(`/employees/${employee.id}/delegations/${delegationId}`, config),
    invalidate: [orgKeys.delegations(employee.id), orgKeys.employee(employee.id)],
    onSuccess: () => notify.success(t('org.toast.saved')),
  });

  const columns: AdminColumn<Delegation>[] = [
    {
      key: 'delegate',
      title: t('org.delegation.delegate'),
      card: 'title',
      render: (d) => d.delegate?.name ?? d.delegateId,
    },
    {
      key: 'range',
      title: t('org.delegation.period'),
      render: (d) => `${fmt(d.fromAt)} - ${fmt(d.toAt)}`,
    },
    {
      key: 'reason',
      title: t('org.delegation.reason'),
      priority: 2,
      render: (d) => d.reason ?? t('common.dash'),
    },
    {
      key: 'status',
      title: t('org.field.status'),
      card: 'badge',
      render: (d) => <ActiveChip active={d.isActive && dayjs(d.toAt).isAfter(dayjs())} />,
    },
    {
      key: 'actions',
      title: t('org.field.actions'),
      card: 'actions',
      render: (d) =>
        canSet && d.isActive ? (
          <Popconfirm
            title={t('org.delegation.confirm_end')}
            okText={t('org.action.yes')}
            cancelText={t('common.button.cancel')}
            onConfirm={() => end.mutateAsync(d.id).catch((e) => handleApiError(e))}
          >
            <Button size="small" type="link" danger>
              {t('org.delegation.end')}
            </Button>
          </Popconfirm>
        ) : null,
    },
  ];

  return (
    <Card>
      <Flex justify="space-between" align="center" wrap gap={8} style={{ marginBottom: 12 }}>
        <span>{t('org.delegation.hint')}</span>
        {canSet && (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setAdding(true)}>
            {t('org.delegation.add')}
          </Button>
        )}
      </Flex>
      <AdminTable
        ariaLabel={t('org.delegation.title')}
        query={{ ...query, data: query.data ? { data: query.data } : undefined }}
        columns={columns}
        rowKey={(d) => d.id}
        empty={{ title: t('org.delegation.empty') }}
      />
      <FormDrawer open={adding} title={t('org.delegation.add')} onClose={() => setAdding(false)}>
        <DelegationForm
          employee={employee}
          onDone={() => setAdding(false)}
          onCancel={() => setAdding(false)}
        />
      </FormDrawer>
    </Card>
  );
}

function DelegationForm({
  employee,
  onDone,
  onCancel,
}: {
  employee: Employee;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const form = useZodForm(delegationSchema, { delegateId: '', range: ['', ''], reason: '' });
  const save = useIdempotentMutation<DelegationValues>({
    mutationFn: (v, config) =>
      api.post(
        `/employees/${employee.id}/delegations`,
        {
          delegateId: v.delegateId,
          fromAt: `${v.range[0]}T00:00:00+05:30`,
          toAt: `${v.range[1]}T23:59:59+05:30`,
          ...(v.reason ? { reason: v.reason } : {}),
        },
        config,
      ),
    invalidate: [orgKeys.delegations(employee.id), orgKeys.employee(employee.id)],
  });
  return (
    <Form<DelegationValues>
      name="delegation"
      form={form}
      submitLabel={t('common.button.save')}
      extra={<CancelButton onCancel={onCancel} />}
      onSubmit={withFieldErrors(async (v) => {
        await save.mutateAsync(v);
        notify.success(t('org.toast.saved'));
        onDone();
      })}
    >
      <FormField<DelegationValues>
        name="delegateId"
        label={t('org.delegation.delegate')}
        render={(f, invalid, id) => (
          <EmployeeSelect
            id={id}
            value={idValue(f.value)}
            onChange={(v) => f.onChange(v ?? '')}
            excludeId={employee.id}
            status={invalid}
          />
        )}
      />
      <FormField<DelegationValues>
        name="range"
        label={t('org.delegation.period')}
        render={(f, invalid, id) => (
          <DatePicker.RangePicker
            id={{ start: id }}
            format={pickerDateFormat}
            status={invalid ? 'error' : undefined}
            disabledDate={(d) => d.isBefore(dayjs(), 'day')}
            value={f.value?.[0] && f.value?.[1] ? [dayjs(f.value[0]), dayjs(f.value[1])] : null}
            onChange={(r) =>
              f.onChange(
                r?.[0] && r[1] ? [r[0].format('YYYY-MM-DD'), r[1].format('YYYY-MM-DD')] : ['', ''],
              )
            }
            style={{ width: '100%' }}
          />
        )}
      />
      <FormField<DelegationValues>
        name="reason"
        label={`${t('org.delegation.reason')} (${t('org.field.optional')})`}
        render={(f, invalid, id) => (
          <Input {...textProps(f)} id={id} status={invalid ? 'error' : undefined} />
        )}
      />
    </Form>
  );
}
