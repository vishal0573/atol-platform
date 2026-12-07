import { Alert, Button, Card, Flex, Radio, Select, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { orgKeys, useBranches, type Employee } from './api';
import { toOptions } from './ui';
import { orgWrite, savedToast, useSubmitLabel } from './orgWrite';

interface Item {
  branchId: string;
  isPrimary: boolean;
}

/** Branches an employee works in (many-to-many) with exactly one primary (US-M01-12). */
export function BranchesPanel({ employee }: { employee: Employee }) {
  const { t } = useTranslation();
  const branches = useBranches({ pageSize: 100, isActive: true });
  const [items, setItems] = useState<Item[]>(employee.employeeBranches);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const saveLabel = useSubmitLabel(t('common.button.save'));
  const save = useIdempotentMutation<Item[]>({
    mutationFn: (v, config) =>
      orgWrite('put', `/employees/${employee.id}/branches`, { branches: v }, config),
    invalidate: [orgKeys.employee(employee.id), orgKeys.employees()],
  });

  const noPrimary = items.length > 0 && !items.some((i) => i.isPrimary);
  const onChange = (ids: string[]) =>
    setItems((cur) => {
      const next = ids.map(
        (id) => cur.find((c) => c.branchId === id) ?? { branchId: id, isPrimary: false },
      );
      const first = next[0];
      if (first && !next.some((n) => n.isPrimary)) next[0] = { ...first, isPrimary: true };
      return next;
    });

  const onSave = async () => {
    setTouched(true);
    setError(null);
    if (noPrimary) return;
    try {
      await save.mutateAsync(items);
      savedToast(t('org.toast.saved'));
      setTouched(false);
    } catch (e) {
      setError(errorMessage(toAppError(e)));
    }
  };

  const nameOf = (id: string) => branches.data?.data.find((b) => b.id === id)?.name ?? id;

  return (
    <Card style={{ maxWidth: 720 }}>
      <Flex vertical gap={12}>
        <Typography.Text type="secondary">{t('org.employee.branches_hint')}</Typography.Text>
        {error && <Alert type="error" showIcon role="alert" message={error} />}
        <label htmlFor="emp-branches">{t('org.employee.branches')}</label>
        <Select
          id="emp-branches"
          mode="multiple"
          showSearch
          optionFilterProp="label"
          value={items.map((i) => i.branchId)}
          onChange={onChange}
          options={toOptions(branches.data?.data, true)}
          loading={branches.isPending}
          placeholder={t('org.field.choose')}
        />
        {items.length > 0 && (
          <Radio.Group
            value={items.find((i) => i.isPrimary)?.branchId}
            onChange={(e) =>
              setItems(items.map((i) => ({ ...i, isPrimary: i.branchId === e.target.value })))
            }
          >
            <Flex vertical gap={4}>
              <Typography.Text strong>{t('org.employee.primary_branch')}</Typography.Text>
              {items.map((i) => (
                <Radio key={i.branchId} value={i.branchId}>
                  {nameOf(i.branchId)}
                </Radio>
              ))}
            </Flex>
          </Radio.Group>
        )}
        {touched && noPrimary && (
          <Typography.Text type="danger" role="alert">
            {t('org.employee.primary_required')}
          </Typography.Text>
        )}
        <div>
          <Button type="primary" loading={save.isPending} onClick={() => void onSave()}>
            {saveLabel}
          </Button>
        </div>
      </Flex>
    </Card>
  );
}
