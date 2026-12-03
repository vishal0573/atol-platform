import { PageContainer } from '@ant-design/pro-components';
import { useQuery } from '@tanstack/react-query';
import { Alert, App, Button, Flex } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/axios';
import { handleApiError } from '@/api/errorHandler';
import { notify } from '@/app/notify';
import { useQueryClient } from '@tanstack/react-query';
import { type Device } from '@/features/access/api';
import { DeviceList } from './DeviceList';

const key = ['me', 'devices'] as const;

/** W-SET-02 (devices part): my signed-in devices, sign out one or all others (ATOL-209/211). */
export default function MyDevicesPage() {
  const { t } = useTranslation();
  const { modal } = App.useApp();
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: key,
    queryFn: async () => (await api.get<{ data: Device[] }>('/me/devices')).data,
  });
  const [revoking, setRevoking] = useState<string | null>(null);
  const [bulk, setBulk] = useState(false);
  const others = (query.data?.data ?? []).filter((d) => !d.current);

  const revokeOne = async (d: Device) => {
    setRevoking(d.id);
    try {
      await api.delete(`/me/devices/${d.id}`);
      notify.success(t('sessions.devices.signed_out'));
      await qc.invalidateQueries({ queryKey: key });
    } catch (e) {
      handleApiError(e);
    } finally {
      setRevoking(null);
    }
  };

  const revokeOthers = () =>
    modal.confirm({
      title: t('sessions.devices.confirm_all_title'),
      content: t('sessions.devices.confirm_all', { count: others.length }),
      okText: t('sessions.devices.signout_others'),
      cancelText: t('common.button.cancel'),
      okButtonProps: { danger: true },
      onOk: async () => {
        setBulk(true);
        const results = await Promise.allSettled(
          others.map((d) => api.delete(`/me/devices/${d.id}`)),
        );
        setBulk(false);
        await qc.invalidateQueries({ queryKey: key });
        const failed = results.filter((r) => r.status === 'rejected');
        if (failed.length === 0)
          notify.success(t('sessions.devices.signed_out_all', { count: others.length }));
        else handleApiError((failed[0] as PromiseRejectedResult).reason);
      },
    });

  return (
    <PageContainer title={t('sessions.devices.title')}>
      <Flex vertical gap={12}>
        <Alert type="info" showIcon message={t('sessions.devices.hint')} />
        {others.length > 0 && (
          <div>
            <Button danger loading={bulk} onClick={revokeOthers}>
              {t('sessions.devices.signout_others')}
            </Button>
          </div>
        )}
        <DeviceList
          ariaLabel={t('sessions.devices.title')}
          query={query}
          canRevoke
          onRevoke={revokeOne}
          revokingId={revoking}
        />
      </Flex>
    </PageContainer>
  );
}
