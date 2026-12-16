import { PageContainer } from '@ant-design/pro-components';
import { useAuthStore } from '@/stores/authStore';
import { RecordHistoryButton } from '@/features/audit/RecordHistory';
import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Descriptions, Flex, Modal, Tabs } from 'antd';
import { Suspense, lazy, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { Form, FormField, useZodForm, vmsg } from '@/components/Form';
import { QueryState } from '@/components/QueryState';
import { usePermission } from '@/hooks/usePermission';
import { formatDate } from '@/lib/dates';
import { Input } from 'antd';
import { FormDrawer } from '../masters/shared';
import { supplyKey, useSupplySave, type VendorAction, type VendorDetail } from './api';
import { applySupplyErrors } from './forms';
import { ContactsPanel } from './ContactsPanel';
import { LinksPanel } from './LinksPanel';
import { RoutesPanel } from './RoutesPanel';
import { BlacklistBadge } from '@/features/blacklist/BlacklistBadge';
import { AppStatusChip, BlacklistTag, VendorStars, VendorStatusChip, VendorTypeTag } from './ui';
import { VendorEditForm } from './VendorForm';

const VendorScorecardTab = lazy(() => import('@/features/scorecards/VendorScorecardTab'));

/** Which lifecycle actions the current status allows (mirrors the server's transition table). */
const ACTIONS: Record<string, VendorAction[]> = {
  PENDING_APPROVAL: ['approve', 'reject'],
  ACTIVE: ['suspend'],
  SUSPENDED: ['reactivate'],
  INACTIVE: ['reactivate'],
};
const REASON_REQUIRED: VendorAction[] = ['reject', 'suspend'];

function ActionForm({
  vendor,
  action,
  onDone,
}: {
  vendor: VendorDetail;
  action: VendorAction;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const save = useSupplySave();
  const needsReason = REASON_REQUIRED.includes(action);
  const schema = z.object({
    note: needsReason
      ? z
          .string()
          .trim()
          .min(1, 'val.required')
          .min(5, vmsg('val.min_length', { n: 5 }))
          .max(300, vmsg('val.max_length', { n: 300 }))
      : z
          .string()
          .trim()
          .max(300, vmsg('val.max_length', { n: 300 }))
          .optional(),
  });
  const form = useZodForm(schema, { note: '' });
  const onSubmit = async (v: z.output<typeof schema>) => {
    try {
      await save('post', `/vendors/${vendor.id}/${action}`, v.note ? { note: v.note } : {});
      notify.success(t(`supply.toast.${action}`));
      onDone();
    } catch (e) {
      if (applySupplyErrors(form, e)) return;
      throw e;
    }
  };
  return (
    <Form
      form={form}
      onSubmit={onSubmit}
      name={`vendor-${action}`}
      guardUnsaved={false}
      submitLabel={t(`supply.action.${action}`)}
      submittingLabel={t('supply.saving')}
      extra={<Button onClick={onDone}>{t('common.button.cancel')}</Button>}
    >
      <p>{t(`supply.action.${action}_body`, { name: vendor.firm })}</p>
      <FormField<{ note?: string }>
        name="note"
        label={t(needsReason ? 'supply.action.reason' : 'supply.action.note')}
        render={(f, invalid, id) => (
          <Input.TextArea
            id={id}
            {...f}
            value={f.value as string}
            rows={3}
            maxLength={300}
            showCount
            status={invalid ? 'error' : undefined}
          />
        )}
      />
    </Form>
  );
}

function Overview({ v }: { v: VendorDetail }) {
  const { t } = useTranslation();
  const dash = t('common.dash');
  return (
    <Descriptions
      bordered
      size="small"
      column={{ xs: 1, sm: 1, md: 2 }}
      labelStyle={{ width: 180 }}
      items={[
        { key: 'type', label: t('supply.field.type'), children: <VendorTypeTag type={v.type} /> },
        {
          key: 'status',
          label: t('supply.field.status'),
          children: <VendorStatusChip status={v.status} />,
        },
        { key: 'gstin', label: t('supply.field.gstin'), children: v.gstin ?? dash },
        { key: 'pan', label: t('supply.field.pan'), children: v.pan ?? dash },
        {
          key: 'base',
          label: t('supply.field.base_location'),
          children: v.baseLocation?.name ?? dash,
        },
        {
          key: 'branch',
          label: t('supply.field.branch'),
          children: v.onboardingBranch?.name ?? dash,
        },
        {
          key: 'lang',
          label: t('supply.field.language'),
          children: t(`supply.lang.${v.language}`),
        },
        {
          key: 'app',
          label: t('supply.field.app_status'),
          children: <AppStatusChip status={v.appStatus} />,
        },
        {
          key: 'since',
          label: t('supply.field.approved_on'),
          children: v.approvedAt ? formatDate(v.approvedAt) : dash,
        },
      ]}
    />
  );
}

export default function VendorDetailPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [sp, setSp] = useSearchParams();
  const canManage = usePermission('vendors.manage');
  const canScore = usePermission('scores.view');
  const canApproveAny = usePermission('vendors.approve');
  const myId = useAuthStore((s) => s.me?.id);
  const myRoles = useAuthStore((s) => (s.me?.roles ?? []).map((r) => r.code));
  // Zonal Head / RM never approve their own add; a Branch Manager or administrator keeps the direct add
  const needsOther =
    (myRoles.includes('ZONAL_HEAD') || myRoles.includes('RM')) &&
    !myRoles.includes('ADMIN') &&
    !myRoles.includes('BRANCH_MANAGER');
  const canBlacklist = usePermission('blacklist.request');
  const [editing, setEditing] = useState(false);
  const [action, setAction] = useState<VendorAction | null>(null);
  const query = useQuery({
    queryKey: supplyKey('vendor', id),
    queryFn: async () => (await api.get<VendorDetail>(`/vendors/${id}`)).data,
  });
  const tab = sp.get('tab') ?? 'overview';

  return (
    <QueryState query={query} isEmpty={(d) => !d}>
      {(v) => (
        <PageContainer
          title={v.firm}
          onBack={() => navigate('/brokers/vendors')}
          breadcrumb={undefined}
          tags={[
            <VendorStatusChip key="s" status={v.status} />,
            <BlacklistBadge key="b" entityType="VENDOR" entityId={v.id} />,
            <VendorStars key="r" rating={v.rating} />,
          ]}
          extra={
            <Flex gap={8} wrap>
              {canApproveAny &&
                (v.status !== 'PENDING_APPROVAL' || v.createdBy !== myId || !needsOther) &&
                (ACTIONS[v.status] ?? []).map((a) => (
                  <Button
                    key={a}
                    type={a === 'approve' ? 'primary' : 'default'}
                    danger={a === 'reject' || a === 'suspend'}
                    onClick={() => setAction(a)}
                  >
                    {t(`supply.action.${a}`)}
                  </Button>
                ))}
              {canBlacklist && !v.blacklisted && (
                <Link
                  to={`/blacklist?entityType=VENDOR&entityId=${v.id}&label=${encodeURIComponent(v.firm)}`}
                >
                  <Button danger>{t('blacklist.request.from_vendor')}</Button>
                </Link>
              )}
              <RecordHistoryButton entity="Vendor" id={v.id} />
              {canManage && (
                <Button onClick={() => setEditing(true)}>{t('supply.action.edit')}</Button>
              )}
            </Flex>
          }
        >
          <Flex vertical gap={12}>
            {v.blacklisted && (
              <Alert
                type="error"
                showIcon
                message={t('supply.blacklisted_banner')}
                description={<BlacklistTag text={t('supply.blacklisted')} />}
              />
            )}
            {v.status === 'PENDING_APPROVAL' && (
              <Alert type="warning" showIcon message={t('supply.pending_banner')} />
            )}
            {v.linkedBrokerBlacklisted && !v.blacklisted && (
              <Alert
                type="warning"
                showIcon
                message={t('supply.links.broker_blacklisted_banner')}
              />
            )}
            <Tabs
              activeKey={tab}
              onChange={(k) => setSp({ tab: k }, { replace: true })}
              items={[
                { key: 'overview', label: t('supply.tab.overview'), children: <Overview v={v} /> },
                {
                  key: 'contacts',
                  label: t('supply.tab.contacts'),
                  children: (
                    <ContactsPanel vendorId={v.id} contacts={v.contacts} canManage={canManage} />
                  ),
                },
                {
                  key: 'routes',
                  label: t('supply.tab.routes'),
                  children: <RoutesPanel vendorId={v.id} canManage={canManage} />,
                },
                ...(canScore
                  ? [
                      {
                        key: 'scorecard',
                        label: t('scorecards.tab'),
                        children: (
                          <Suspense fallback={null}>
                            <VendorScorecardTab vendorId={v.id} />
                          </Suspense>
                        ),
                      },
                    ]
                  : []),
                {
                  key: 'links',
                  label: t('supply.tab.links'),
                  children: <LinksPanel vendorId={v.id} type={v.type} canManage={canManage} />,
                },
              ]}
            />
            <Link to="/brokers/vendors">{t('supply.back_to_list')}</Link>
          </Flex>
          <FormDrawer
            open={editing}
            title={t('supply.vendor.edit')}
            onClose={() => setEditing(false)}
          >
            {(setDirty) => (
              <VendorEditForm vendor={v} onDone={() => setEditing(false)} setDirty={setDirty} />
            )}
          </FormDrawer>
          <Modal
            open={!!action}
            title={action ? t(`supply.action.${action}_title`, { name: v.firm }) : ''}
            footer={null}
            onCancel={() => setAction(null)}
            destroyOnHidden
          >
            {action && <ActionForm vendor={v} action={action} onDone={() => setAction(null)} />}
          </Modal>
        </PageContainer>
      )}
    </QueryState>
  );
}
