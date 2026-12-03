import { Alert, Button, Input, List, Modal, Radio, Select, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { errorMessage } from '@/api/errorHandler';
import { toAppError } from '@/api/problem';
import { fetchPage } from '@/features/masters/api';
import { useBp } from '@/hooks/useBp';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useEmployeeSearch } from '@/features/tasks/api';
import type { Conversation } from './api';

interface Opt {
  value: string;
  label: string;
}

function useSearch(
  path: string,
  q: string,
  label: (r: Record<string, unknown>) => string,
  enabled = true,
) {
  return useQuery({
    queryKey: ['wa', 'search', path, q],
    enabled,
    staleTime: 30_000,
    meta: { silent: true },
    queryFn: async (): Promise<Opt[]> =>
      (
        await fetchPage<Record<string, unknown>>(path, { q: q || undefined, pageSize: 20 })
      ).data.map((r) => ({
        value: r['id'] as string,
        label: label(r),
      })),
  });
}

/** Link a conversation to a vendor and / or the requirement it is about (US-M17-06). */
export function LinkModal({
  conversation,
  onSubmit,
  onClose,
}: {
  conversation: Conversation;
  onSubmit: (body: {
    vendorId?: string;
    enquiryId?: string;
    placementId?: string;
    unlinkRequirement?: boolean;
  }) => Promise<unknown>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const bp = useBp();
  const [vendorId, setVendorId] = useState<string>();
  const [kind, setKind] = useState<'none' | 'enquiry' | 'placement'>(
    conversation.linkedEnquiry ? 'enquiry' : conversation.linkedPlacement ? 'placement' : 'none',
  );
  const [reqId, setReqId] = useState<string>();
  const [vq, setVq] = useState('');
  const [rq, setRq] = useState('');
  const dvq = useDebouncedValue(vq, 300);
  const drq = useDebouncedValue(rq, 300);
  const vendors = useSearch('/vendors', dvq, (r) => String(r['firm'] ?? r['name'] ?? ''));
  const reqs = useSearch(
    kind === 'enquiry' ? '/enquiries' : '/placements',
    drq,
    (r) => String(r['number'] ?? ''),
    kind !== 'none',
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const body = {
    ...(vendorId ? { vendorId } : {}),
    ...(kind === 'enquiry' && reqId ? { enquiryId: reqId } : {}),
    ...(kind === 'placement' && reqId ? { placementId: reqId } : {}),
    ...(kind === 'none' && (conversation.linkedEnquiry || conversation.linkedPlacement)
      ? { unlinkRequirement: true }
      : {}),
  };
  const empty = Object.keys(body).length === 0;

  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(body);
    } catch (e) {
      setError(errorMessage(toAppError(e)));
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      title={t('wa.link.title')}
      onCancel={() => !busy && onClose()}
      maskClosable={false}
      width={bp === 'xs' ? '100%' : 520}
      style={bp === 'xs' ? { top: 0, maxWidth: '100vw', margin: 0, paddingBottom: 0 } : undefined}
      footer={[
        <Button key="c" disabled={busy} onClick={onClose}>
          {t('common.button.cancel')}
        </Button>,
        <Button key="s" type="primary" loading={busy} disabled={empty} onClick={() => void save()}>
          {t('common.button.save')}
        </Button>,
      ]}
    >
      <Typography.Paragraph type="secondary">{t('wa.link.help')}</Typography.Paragraph>
      <Typography.Text strong>{t('wa.link.vendor')}</Typography.Text>
      {conversation.vendor && (
        <div>
          <Typography.Text type="secondary">
            {t('wa.link.current', { name: conversation.vendor.firm })}
          </Typography.Text>
        </div>
      )}
      <Select
        showSearch
        allowClear
        filterOption={false}
        style={{ width: '100%', margin: '4px 0 16px' }}
        placeholder={t('wa.link.vendor_ph')}
        aria-label={t('wa.link.vendor')}
        value={vendorId}
        onChange={setVendorId}
        onSearch={setVq}
        options={vendors.data}
        loading={vendors.isFetching}
      />
      <Typography.Text strong>{t('wa.link.requirement')}</Typography.Text>
      <div style={{ margin: '4px 0' }}>
        <Radio.Group
          value={kind}
          onChange={(e) => {
            setKind(e.target.value);
            setReqId(undefined);
          }}
          options={[
            { value: 'none', label: t('wa.link.none') },
            { value: 'enquiry', label: t('wa.link.enquiry') },
            { value: 'placement', label: t('wa.link.placement') },
          ]}
        />
      </div>
      {kind !== 'none' && (
        <Select
          showSearch
          filterOption={false}
          style={{ width: '100%' }}
          placeholder={t('wa.link.req_ph')}
          aria-label={t('wa.link.requirement')}
          value={reqId}
          onChange={setReqId}
          onSearch={setRq}
          options={reqs.data}
          loading={reqs.isFetching}
        />
      )}
      {error && (
        <Alert type="error" showIcon role="alert" message={error} style={{ marginTop: 12 }} />
      )}
    </Modal>
  );
}

/** Pick the colleague who owns a conversation. */
export function AssignModal({
  conversation,
  onSubmit,
  onClose,
}: {
  conversation: Conversation;
  onSubmit: (employeeId: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const bp = useBp();
  const [q, setQ] = useState('');
  const dq = useDebouncedValue(q.trim(), 300);
  const people = useEmployeeSearch(dq, conversation.branch?.id);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <Modal
      open
      title={t('wa.assign.title')}
      footer={null}
      onCancel={() => !busy && onClose()}
      width={bp === 'xs' ? '100%' : 440}
      style={bp === 'xs' ? { top: 0, maxWidth: '100vw', margin: 0, paddingBottom: 0 } : undefined}
    >
      <Input
        allowClear
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={t('wa.assign.search')}
        aria-label={t('wa.assign.search')}
        style={{ marginBottom: 8 }}
      />
      <List
        size="small"
        loading={people.isFetching}
        style={{ maxHeight: 280, overflowY: 'auto', marginBottom: 8 }}
        locale={{ emptyText: t('state.empty.no_results') }}
        dataSource={people.data ?? []}
        renderItem={(e) => (
          <List.Item
            actions={[
              <Button
                key="a"
                type="primary"
                size="small"
                loading={busy === e.id}
                disabled={!!busy}
                onClick={() => {
                  setBusy(e.id);
                  setError(null);
                  onSubmit(e.id).catch((err) => {
                    setError(errorMessage(toAppError(err)));
                    setBusy(null);
                  });
                }}
              >
                {t('wa.assign.pick')}
              </Button>,
            ]}
          >
            {e.name}
          </List.Item>
        )}
      />
      {error && <Alert type="error" showIcon role="alert" message={error} />}
    </Modal>
  );
}
