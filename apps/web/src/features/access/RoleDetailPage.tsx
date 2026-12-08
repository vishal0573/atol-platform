import { PageContainer } from '@ant-design/pro-components';
import { useNeedsChangeApproval, useSendForApproval } from '@/features/approvals/changeRequest';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Flex,
  Input,
  Popconfirm,
  Row,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { api } from '@/api/axios';
import { errorMessage } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';
import { notify } from '@/app/notify';
import { QueryState } from '@/components/QueryState';
import { ActiveChip } from '@/features/org/ui';
import { OrgChangeHost, orgWrite, savedToast } from '@/features/org/orgWrite';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';
import { usePermission } from '@/hooks/usePermission';
import {
  accessKeys,
  useFieldGroups,
  usePermissions,
  useRole,
  type FieldGroup,
  type Permission,
  type RoleDetail,
  type SetResult,
} from './api';
import { actionLabel, fieldGroupHint, fieldGroupLabel, moduleLabel } from './labels';
import { RoleForm } from './RoleForm';

/** Role edit: details, permissions grouped by module, confidential field groups (ATOL-210). */
export default function RoleDetailPage() {
  const { id = '' } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const role = useRole(id);
  return (
    <QueryState query={role} skeleton={{ variant: 'detail' }}>
      {(r) => (
        <PageContainer
          title={r.name}
          onBack={() => navigate('/admin/roles')}
          tags={
            <>
              {r.isSystem && <Tag>{t('access.role.system')}</Tag>}
              <ActiveChip active={r.isActive} />
            </>
          }
          subTitle={r.code}
        >
          <Tabs
            items={[
              { key: 'details', label: t('access.tab.details'), children: <DetailsTab role={r} /> },
              {
                key: 'permissions',
                label: t('access.tab.permissions'),
                children: <PermissionsTab role={r} />,
              },
              {
                key: 'fields',
                label: t('access.tab.field_groups'),
                children: <FieldGroupsTab role={r} />,
              },
            ]}
          />
          <OrgChangeHost />
        </PageContainer>
      )}
    </QueryState>
  );
}

function DetailsTab({ role }: { role: RoleDetail }) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const toggle = useIdempotentMutation<boolean>({
    // MD / Director: sent for approval instead (D-95)
    mutationFn: (isActive, config) => orgWrite('patch', `/roles/${role.id}`, { isActive }, config),
    invalidate: [accessKeys.all],
    onSuccess: () => savedToast(t('org.toast.saved'), 'access.roles'),
  });
  const run = async (next: boolean) => {
    setError(null);
    try {
      await toggle.mutateAsync(next);
    } catch (e) {
      setError(errorMessage(toAppError(e)));
    }
  };
  return (
    <Row gutter={[16, 16]}>
      <Col xs={24} xl={14}>
        <Card>
          <RoleForm item={role} onSaved={() => undefined} onCancel={() => window.history.back()} />
        </Card>
      </Col>
      <Col xs={24} xl={10}>
        <Card title={t('access.role.status_card')}>
          <Flex vertical gap={12}>
            <Typography.Text>
              {t('access.role.users_count', { count: role.userCount })}
            </Typography.Text>
            {error && <Alert type="error" showIcon role="alert" message={error} />}
            {role.isSystem && <Alert type="info" showIcon message={t('access.role.system_note')} />}
            {role.isActive ? (
              <Popconfirm
                title={t('access.role.confirm_deactivate', { name: role.name })}
                okText={t('org.action.yes')}
                cancelText={t('common.button.cancel')}
                onConfirm={() => void run(false)}
              >
                <Button danger loading={toggle.isPending} disabled={role.isSystem}>
                  {t('org.action.deactivate')}
                </Button>
              </Popconfirm>
            ) : (
              <Button loading={toggle.isPending} onClick={() => void run(true)}>
                {t('org.action.activate')}
              </Button>
            )}
          </Flex>
        </Card>
      </Col>
    </Row>
  );
}

function SavedNotice({ result }: { result: SetResult | null }) {
  const { t } = useTranslation();
  if (!result) return null;
  return (
    <Alert
      type="success"
      showIcon
      role="status"
      message={t('access.saved.title')}
      description={t('access.saved.affected', { count: result.affectedUsers })}
      style={{ marginBottom: 12 }}
    />
  );
}

// ------------------------------------------------------------------------------ permissions
function PermissionsTab({ role }: { role: RoleDetail }) {
  const perms = usePermissions();
  return (
    <QueryState query={perms} skeleton={{ variant: 'detail' }}>
      {(list) => <PermissionsEditor role={role} all={list} />}
    </QueryState>
  );
}

function PermissionsEditor({ role, all }: { role: RoleDetail; all: Permission[] }) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<Set<string>>(new Set(role.permissions));
  const [search, setSearch] = useState('');
  const [result, setResult] = useState<SetResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const save = useIdempotentMutation<string[], SetResult>({
    mutationFn: async (codes, config) =>
      (await api.put<SetResult>(`/roles/${role.id}/permissions`, { codes }, config)).data,
    invalidate: [accessKeys.all],
  });
  // MD / Director: the change is proposed, not saved (doc 03 "A" cells, G1)
  const viaApproval = useNeedsChangeApproval('access.roles');
  const proposal = useSendForApproval(() => setSent(true));
  const [sent, setSent] = useState(false);

  const grouped = useMemo(() => {
    const m = new Map<string, Permission[]>();
    for (const p of all) m.set(p.module, [...(m.get(p.module) ?? []), p]);
    const needle = search.trim().toLowerCase();
    return [...m.entries()]
      .map(([module, items]) => ({
        module,
        items: needle
          ? items.filter(
              (p) =>
                p.code.includes(needle) ||
                moduleLabel(module).toLowerCase().includes(needle) ||
                actionLabel(p.action).toLowerCase().includes(needle),
            )
          : items,
      }))
      .filter((g) => g.items.length > 0)
      .sort((a, b) => moduleLabel(a.module).localeCompare(moduleLabel(b.module)));
  }, [all, search]);

  const original = useMemo(() => new Set(role.permissions), [role.permissions]);
  const dirty = selected.size !== original.size || [...selected].some((c) => !original.has(c));

  const toggle = (codes: string[], on: boolean) =>
    setSelected((cur) => {
      const next = new Set(cur);
      codes.forEach((c) => (on ? next.add(c) : next.delete(c)));
      return next;
    });

  const onSave = async () => {
    setError(null);
    setResult(null);
    setSent(false);
    if (viaApproval) {
      proposal.ask('ROLE_PERMISSIONS', { roleId: role.id, codes: [...selected].sort() });
      return;
    }
    try {
      const res = await save.mutateAsync([...selected].sort());
      setResult(res);
      notify.success(t('access.saved.toast', { count: res.affectedUsers }));
    } catch (e) {
      setError(errorMessage(toAppError(e)));
    }
  };

  return (
    <Flex vertical gap={12}>
      <Typography.Text type="secondary">
        {t('access.perm.hint', { selected: selected.size, total: all.length })}
      </Typography.Text>
      <SavedNotice result={result} />
      {sent && (
        <Alert type="info" showIcon role="status" message={t('approvals.change.sent_notice')} />
      )}
      {proposal.dialog}
      {error && <Alert type="error" showIcon role="alert" message={error} />}
      <Input.Search
        allowClear
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={t('access.perm.search')}
        aria-label={t('access.perm.search')}
        style={{ maxWidth: 360 }}
      />
      {grouped.length === 0 && <Typography.Text>{t('state.empty.no_results')}</Typography.Text>}
      <Row gutter={[12, 12]}>
        {grouped.map((g) => {
          const codes = g.items.map((p) => p.code);
          const count = codes.filter((c) => selected.has(c)).length;
          return (
            <Col key={g.module} xs={24} md={12} xl={8}>
              <Card
                size="small"
                title={
                  <Checkbox
                    checked={count === codes.length}
                    indeterminate={count > 0 && count < codes.length}
                    onChange={(e) => toggle(codes, e.target.checked)}
                  >
                    {moduleLabel(g.module)}
                  </Checkbox>
                }
                extra={
                  <Typography.Text type="secondary">
                    {count}/{codes.length}
                  </Typography.Text>
                }
              >
                <Flex vertical gap={4}>
                  {g.items.map((p) => (
                    <Checkbox
                      key={p.code}
                      checked={selected.has(p.code)}
                      onChange={(e) => toggle([p.code], e.target.checked)}
                    >
                      {actionLabel(p.action)}
                    </Checkbox>
                  ))}
                </Flex>
              </Card>
            </Col>
          );
        })}
      </Row>
      <Flex gap={8} wrap>
        <Button
          type="primary"
          disabled={!dirty}
          loading={save.isPending}
          onClick={() => void onSave()}
        >
          {t('common.button.save')}
        </Button>
        {dirty && (
          <Button onClick={() => setSelected(new Set(original))}>{t('common.button.reset')}</Button>
        )}
      </Flex>
    </Flex>
  );
}

// ------------------------------------------------------------------------------ field groups
function FieldGroupsTab({ role }: { role: RoleDetail }) {
  const groups = useFieldGroups();
  const canEdit = usePermission('access.field_groups');
  return (
    <QueryState query={groups} skeleton={{ variant: 'detail', rows: 3 }}>
      {(list) => <FieldGroupsEditor role={role} all={list} canEdit={canEdit} />}
    </QueryState>
  );
}

function FieldGroupsEditor({
  role,
  all,
  canEdit,
}: {
  role: RoleDetail;
  all: FieldGroup[];
  canEdit: boolean;
}) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState<string[]>(role.fieldGroups);
  const [result, setResult] = useState<SetResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const save = useIdempotentMutation<string[], SetResult>({
    mutationFn: async (codes, config) =>
      (await api.put<SetResult>(`/roles/${role.id}/field-groups`, { codes }, config)).data,
    invalidate: [accessKeys.all],
  });
  const viaApproval = useNeedsChangeApproval('access.field_groups');
  const proposal = useSendForApproval(() => setSent(true));
  const [sent, setSent] = useState(false);
  const dirty =
    JSON.stringify([...selected].sort()) !== JSON.stringify([...role.fieldGroups].sort());
  const onSave = async () => {
    setError(null);
    setResult(null);
    setSent(false);
    if (viaApproval) {
      proposal.ask('ROLE_FIELD_GROUPS', { roleId: role.id, codes: [...selected].sort() });
      return;
    }
    try {
      const res = await save.mutateAsync(selected);
      setResult(res);
      notify.success(t('access.saved.toast', { count: res.affectedUsers }));
    } catch (e) {
      setError(errorMessage(toAppError(e)));
    }
  };
  return (
    <Flex vertical gap={12}>
      <Alert type="info" showIcon message={t('access.fields.note')} />
      {sent && (
        <Alert type="info" showIcon role="status" message={t('approvals.change.sent_notice')} />
      )}
      {proposal.dialog}
      <SavedNotice result={result} />
      {error && <Alert type="error" showIcon role="alert" message={error} />}
      <Card>
        <Flex vertical gap={12}>
          {all.map((g) => (
            <div key={g.code}>
              <Checkbox
                disabled={!canEdit}
                checked={selected.includes(g.code)}
                onChange={(e) =>
                  setSelected((cur) =>
                    e.target.checked ? [...cur, g.code] : cur.filter((c) => c !== g.code),
                  )
                }
              >
                <Typography.Text strong>{fieldGroupLabel(g.code, g.name)}</Typography.Text>
              </Checkbox>
              {fieldGroupHint(g.code) && (
                <div style={{ paddingInlineStart: 24 }}>
                  <Typography.Text type="secondary">{fieldGroupHint(g.code)}</Typography.Text>
                </div>
              )}
            </div>
          ))}
        </Flex>
      </Card>
      {!canEdit && (
        <Typography.Text type="secondary">{t('access.fields.no_permission')}</Typography.Text>
      )}
      {canEdit && (
        <div>
          <Button
            type="primary"
            disabled={!dirty}
            loading={save.isPending}
            onClick={() => void onSave()}
          >
            {t('common.button.save')}
          </Button>
        </div>
      )}
    </Flex>
  );
}
