import { PageContainer } from '@ant-design/pro-components';
import { Alert, Button, Card, Flex, Modal, Popconfirm, Select, Tabs, Typography } from 'antd';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '@/api/axios';
import { handleApiError } from '@/api/errorHandler';
import { notify } from '@/app/notify';
import { QueryState } from '@/components/QueryState';
import { describeError } from '@/features/org/formUtils';
import {
  ChangeNotice,
  OrgChangeHost,
  orgWrite,
  savedToast,
  useSubmitLabel,
} from '@/features/org/orgWrite';
import { useBranches, useRegions, useZones } from '@/features/org/api';
import { toOptions } from '@/features/org/ui';
import { DeviceList } from '@/features/sessions/DeviceList';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { usePermission } from '@/hooks/usePermission';
import { useAuthStore } from '@/stores/authStore';
import { accessKeys, useRoles, useUserRoles, type Device, type UserRoleRow } from './api';

type ScopeType = 'COMPANY' | 'ZONE' | 'REGION' | 'BRANCH';
interface Row {
  roleId: string;
  scopeType?: ScopeType;
  scopeId?: string;
}

/** W-USR-02 / W-USR-05: one user's roles and signed-in devices (ATOL-209, ATOL-210). */
export default function UserAccessPage() {
  const { userId = '' } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const canRoles = usePermission('access.roles');
  const canSessions = usePermission('access.sessions');
  return (
    <PageContainer
      title={t('access.user.title')}
      subTitle={userId}
      onBack={() => navigate('/admin/user-access')}
    >
      <Tabs
        items={[
          ...(canRoles
            ? [
                {
                  key: 'roles',
                  label: t('access.user.tab_roles'),
                  children: <UserRoles userId={userId} />,
                },
              ]
            : []),
          ...(canSessions
            ? [
                {
                  key: 'devices',
                  label: t('access.user.tab_devices'),
                  children: <UserDevices userId={userId} />,
                },
              ]
            : []),
        ]}
      />
    </PageContainer>
  );
}

// ------------------------------------------------------------------------------ roles
function UserRoles({ userId }: { userId: string }) {
  const q = useUserRoles(userId);
  return (
    <QueryState query={q} isEmpty={() => false} skeleton={{ variant: 'detail' }}>
      {(rows) => <UserRolesEditor key={JSON.stringify(rows)} userId={userId} current={rows} />}
    </QueryState>
  );
}

function UserRolesEditor({ userId, current }: { userId: string; current: UserRoleRow[] }) {
  const { t } = useTranslation();
  const me = useAuthStore((s) => s.me);
  const roles = useRoles({ pageSize: 100 });
  const zones = useZones({ pageSize: 100, isActive: true });
  const regions = useRegions({ pageSize: 100, isActive: true });
  const branches = useBranches({ pageSize: 100, isActive: true });
  const [rows, setRows] = useState<Row[]>(
    current.map((r) => ({
      roleId: r.roleId,
      scopeType: r.scopeType ?? undefined,
      scopeId: r.scopeId ?? undefined,
    })),
  );
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<boolean | null>(null);
  const isSelf = me?.id === userId;
  const saveLabel = useSubmitLabel(t('common.button.save'), 'access.roles');
  // MD / Director: `orgWrite` sends a change request instead of saving (D-95); `sent` is false when the dialog was closed
  const save = useIdempotentMutation<Row[], { sessionsRevoked?: boolean; sent?: boolean }>({
    mutationFn: async (v, config) => {
      const { data, sent } = await orgWrite<{ sessionsRevoked: boolean }>(
        'put',
        `/users/${userId}/roles`,
        { roles: v },
        config,
      );
      return { ...(data ?? {}), ...(sent !== undefined ? { sent } : {}) };
    },
    invalidate: [accessKeys.userRoles(userId), accessKeys.userDevices(userId)],
  });

  const patch = (i: number, p: Partial<Row>) =>
    setRows((cur) => cur.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const used = new Set(rows.map((r) => r.roleId));
  const roleOptions = (roles.data?.data ?? [])
    .filter((r) => r.isActive)
    .map((r) => ({ value: r.id, label: `${r.name} (${r.code})` }));
  const scopeOptions = (st?: ScopeType) =>
    st === 'ZONE'
      ? toOptions(zones.data?.data)
      : st === 'REGION'
        ? toOptions(regions.data?.data)
        : toOptions(branches.data?.data, true);
  const incomplete = rows.some(
    (r) => !r.roleId || (r.scopeType && r.scopeType !== 'COMPANY' && !r.scopeId),
  );

  const onSave = async () => {
    setError(null);
    setDone(null);
    if (incomplete) return setError(t('access.user.incomplete'));
    try {
      const res = await save.mutateAsync(
        rows.map((r) => ({
          roleId: r.roleId,
          ...(r.scopeType
            ? { scopeType: r.scopeType, ...(r.scopeId ? { scopeId: r.scopeId } : {}) }
            : {}),
        })),
      );
      if (res.sent !== undefined) return; // sent for approval, or the dialog was closed: nothing was saved
      setDone(!!res.sessionsRevoked);
      savedToast(t('org.toast.saved'), 'access.roles');
    } catch (e) {
      setError(describeError(e));
    }
  };

  return (
    <Card style={{ maxWidth: 820 }}>
      <Flex vertical gap={12}>
        <ChangeNotice code="access.roles" />
        {isSelf && <Alert type="warning" showIcon message={t('access.user.self_note')} />}
        <Typography.Text type="secondary">{t('access.user.roles_hint')}</Typography.Text>
        {error && <Alert type="error" showIcon role="alert" message={error} />}
        {done !== null && (
          <Alert
            type="success"
            showIcon
            role="status"
            message={done ? t('access.user.saved_signed_out') : t('access.user.saved_no_change')}
          />
        )}
        {rows.length === 0 && <Typography.Text>{t('access.user.no_roles')}</Typography.Text>}
        {rows.map((r, i) => (
          <Flex key={i} gap={8} wrap align="center">
            <Select
              value={r.roleId || undefined}
              onChange={(v) => patch(i, { roleId: v })}
              options={roleOptions.map((o) => ({
                ...o,
                disabled: used.has(o.value) && o.value !== r.roleId,
              }))}
              loading={roles.isPending}
              showSearch
              optionFilterProp="label"
              placeholder={t('access.user.pick_role')}
              aria-label={t('access.user.pick_role')}
              disabled={isSelf}
              style={{ flex: '1 1 220px', minWidth: 180 }}
            />
            <Select<ScopeType | 'NONE'>
              value={r.scopeType ?? 'NONE'}
              onChange={(v) =>
                patch(
                  i,
                  v === 'NONE'
                    ? { scopeType: undefined, scopeId: undefined }
                    : { scopeType: v, scopeId: undefined },
                )
              }
              aria-label={t('access.user.scope_type')}
              disabled={isSelf}
              options={[
                { value: 'NONE', label: t('access.user.scope_default') },
                { value: 'COMPANY', label: t('org.scope.company') },
                { value: 'ZONE', label: t('org.scope.zone') },
                { value: 'REGION', label: t('org.scope.region') },
                { value: 'BRANCH', label: t('org.scope.branch') },
              ]}
              style={{ width: 160 }}
            />
            {r.scopeType && r.scopeType !== 'COMPANY' && (
              <Select
                value={r.scopeId}
                onChange={(v) => patch(i, { scopeId: v })}
                options={scopeOptions(r.scopeType)}
                showSearch
                optionFilterProp="label"
                placeholder={t('org.field.choose')}
                aria-label={t('access.user.scope_value')}
                disabled={isSelf}
                style={{ width: 200 }}
              />
            )}
            <Button
              type="text"
              danger
              icon={<DeleteOutlined />}
              aria-label={t('org.action.remove')}
              disabled={isSelf}
              onClick={() => setRows(rows.filter((_, j) => j !== i))}
            />
          </Flex>
        ))}
        <Flex gap={8} wrap>
          <Button
            icon={<PlusOutlined />}
            disabled={isSelf}
            onClick={() => setRows([...rows, { roleId: '' }])}
          >
            {t('access.user.add_role')}
          </Button>
          <Popconfirm
            title={t('access.user.confirm_save')}
            okText={t('org.action.yes')}
            cancelText={t('common.button.cancel')}
            disabled={isSelf}
            onConfirm={() => void onSave()}
          >
            <Button type="primary" loading={save.isPending} disabled={isSelf}>
              {saveLabel}
            </Button>
          </Popconfirm>
        </Flex>
      </Flex>
      <OrgChangeHost />
    </Card>
  );
}

// ------------------------------------------------------------------------------ devices
function UserDevices({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [revoking, setRevoking] = useState<string | null>(null);
  const query = useQuery({
    queryKey: accessKeys.userDevices(userId),
    queryFn: async () => (await api.get<{ data: Device[] }>(`/users/${userId}/devices`)).data,
  });
  const refresh = () => qc.invalidateQueries({ queryKey: accessKeys.userDevices(userId) });
  const revokeAll = useIdempotentMutation<void>({
    mutationFn: (_v, config) => api.post(`/users/${userId}/sessions/revoke`, {}, config),
    invalidate: [accessKeys.userDevices(userId)],
    onSuccess: () => notify.success(t('access.user.signed_out_all')),
  });
  return (
    <Flex vertical gap={12}>
      <ResetPassword userId={userId} />
      <Typography.Text type="secondary">{t('access.user.devices_hint')}</Typography.Text>
      {(query.data?.data.length ?? 0) > 0 && (
        <div>
          <Popconfirm
            title={t('access.user.confirm_signout_all')}
            okText={t('sessions.devices.signout_everywhere')}
            cancelText={t('common.button.cancel')}
            okButtonProps={{ danger: true }}
            onConfirm={() => revokeAll.mutateAsync().catch((e) => handleApiError(e))}
          >
            <Button danger loading={revokeAll.isPending}>
              {t('sessions.devices.signout_everywhere')}
            </Button>
          </Popconfirm>
        </div>
      )}
      <DeviceList
        ariaLabel={t('access.user.tab_devices')}
        query={query}
        canRevoke
        revokingId={revoking}
        onRevoke={async (d) => {
          setRevoking(d.id);
          try {
            await api.delete(`/users/${userId}/devices/${d.id}`);
            notify.success(t('sessions.devices.signed_out'));
            await refresh();
          } catch (e) {
            handleApiError(e);
          } finally {
            setRevoking(null);
          }
        }}
      />
    </Flex>
  );
}

// ------------------------------------------------------------------------------ password
/** Admin-only temporary password; the server shows it once and never stores it. */
function ResetPassword({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const [password, setPassword] = useState<string | null>(null);
  const reset = useIdempotentMutation<void, { temporaryPassword: string }>({
    mutationFn: async (_v, config) =>
      (await api.post<{ temporaryPassword: string }>(`/users/${userId}/reset-password`, {}, config))
        .data,
    invalidate: [accessKeys.userDevices(userId)],
    onSuccess: (res) => setPassword(res.temporaryPassword),
  });
  const copy = async () => {
    if (!password) return;
    await navigator.clipboard?.writeText(password);
    notify.success(t('access.user.reset_copied'));
  };
  return (
    <div>
      <Popconfirm
        title={t('access.user.reset_confirm')}
        okText={t('access.user.reset_password')}
        cancelText={t('common.button.cancel')}
        onConfirm={() => reset.mutateAsync().catch((e) => handleApiError(e))}
      >
        <Button loading={reset.isPending}>{t('access.user.reset_password')}</Button>
      </Popconfirm>
      {password !== null && (
        <Modal
          open
          title={t('access.user.reset_done_title')}
          closable={false}
          maskClosable={false}
          keyboard={false}
          onCancel={() => setPassword(null)}
          footer={[
            <Button key="copy" onClick={copy}>
              {t('access.user.reset_copy')}
            </Button>,
            <Button key="close" type="primary" onClick={() => setPassword(null)}>
              {t('access.user.reset_close')}
            </Button>,
          ]}
        >
          <Typography.Paragraph>{t('access.user.reset_done_hint')}</Typography.Paragraph>
          <Typography.Text code copyable={false} style={{ fontSize: 20 }}>
            {password}
          </Typography.Text>
        </Modal>
      )}
    </div>
  );
}
