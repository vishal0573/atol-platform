import { Alert, Button, Modal, DatePicker, Flex, Typography } from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { api } from '@/api/axios';
import { errorMessage } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { pickerDateFormat } from '@/lib/dates';
import { orgKeys, type Employee } from './api';
import { EmployeeSelect } from './ui';

/** Mark an employee as exited and hand open work to another person (US-M01-11). */
export function DeactivateButton({ employee }: { employee: Employee }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [receiver, setReceiver] = useState<string | null>(null);
  const [exitedOn, setExitedOn] = useState<string>(dayjs().format('YYYY-MM-DD'));
  const [error, setError] = useState<string | null>(null);
  const save = useIdempotentMutation<{ reassignToEmployeeId?: string; exitedOn: string }>({
    mutationFn: (v, config) => api.post(`/employees/${employee.id}/deactivate`, v, config),
    invalidate: [orgKeys.all],
  });

  const submit = async () => {
    setError(null);
    try {
      await save.mutateAsync({ ...(receiver ? { reassignToEmployeeId: receiver } : {}), exitedOn });
      notify.success(t('org.toast.saved'));
      setOpen(false);
      navigate('/admin/employees');
    } catch (e) {
      setError(errorMessage(toAppError(e)));
    }
  };

  return (
    <>
      <Button danger onClick={() => setOpen(true)}>
        {t('org.employee.deactivate')}
      </Button>
      <Modal
        open={open}
        title={t('org.employee.deactivate_title', { name: employee.name })}
        onCancel={() => setOpen(false)}
        onOk={() => void submit()}
        okText={t('org.employee.deactivate')}
        okButtonProps={{ danger: true, loading: save.isPending }}
        cancelText={t('common.button.cancel')}
        destroyOnClose
      >
        <Flex vertical gap={12}>
          <Typography.Text>{t('org.employee.deactivate_hint')}</Typography.Text>
          {error && <Alert type="error" showIcon role="alert" message={error} />}
          <label htmlFor="exit-receiver">{t('org.employee.reassign_to')}</label>
          <EmployeeSelect
            id="exit-receiver"
            value={receiver}
            onChange={setReceiver}
            excludeId={employee.id}
          />
          <label htmlFor="exit-date">{t('org.employee.exited_on')}</label>
          <DatePicker
            id="exit-date"
            format={pickerDateFormat}
            allowClear={false}
            value={dayjs(exitedOn)}
            onChange={(d) => d && setExitedOn(d.format('YYYY-MM-DD'))}
          />
        </Flex>
      </Modal>
    </>
  );
}
