import { WarningOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import { Alert, Card, Flex, Typography } from 'antd';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { api } from '@/api/axios';
import { notify } from '@/app/notify';
import { Form, FormField, useZodForm } from '@/components/Form';
import { QueryState } from '@/components/QueryState';
import { formatDate } from '@/lib/dates';
import { Link } from 'react-router-dom';
import { supplyKey, useSupplySave, type VendorStatus, type VendorType } from './api';
import { applySupplyErrors } from './forms';
import { BlacklistTag, VendorStatusChip, VendorSelect, VendorTypeTag } from './ui';

interface LinkRow {
  linkId: string;
  since: string | null;
  id: string;
  firm: string;
  type: VendorType;
  status: VendorStatus;
  blacklisted?: boolean;
}
interface Links {
  owners: LinkRow[];
  brokers: LinkRow[];
}

const schema = z.object({ ownerIds: z.array(z.string()).max(200, 'val.max_items') });
type Values = z.input<typeof schema>;

function OwnersForm({ brokerId, owners }: { brokerId: string; owners: LinkRow[] }) {
  const { t } = useTranslation();
  const save = useSupplySave();
  const form = useZodForm(schema, { ownerIds: owners.map((o) => o.id) });
  const onSubmit = async (v: z.output<typeof schema>) => {
    try {
      await save('put', `/vendors/${brokerId}/owners`, { ownerIds: v.ownerIds });
      notify.success(t('supply.toast.links_saved', { count: v.ownerIds.length }));
    } catch (e) {
      if (applySupplyErrors(form, e)) return;
      throw e;
    }
  };
  return (
    <Form
      form={form}
      onSubmit={onSubmit}
      name="vendor-owners"
      guardUnsaved={false}
      submitLabel={t('supply.links.save')}
      submittingLabel={t('supply.saving')}
    >
      <FormField<Values>
        name="ownerIds"
        label={t('supply.links.owners')}
        extra={t('supply.links.owners_hint')}
        render={(f, invalid, id) => (
          <VendorSelect
            multiple
            id={id}
            value={f.value as string[]}
            onChange={(v) => f.onChange((v as string[]) ?? [])}
            onBlur={f.onBlur}
            invalid={invalid}
            excludeTypes={['BROKER']}
            excludeIds={[brokerId]}
            seed={owners}
            placeholder={t('supply.links.owners_placeholder')}
          />
        )}
      />
    </Form>
  );
}

function LinkList({ rows, warnBlacklisted }: { rows: LinkRow[]; warnBlacklisted?: boolean }) {
  const { t } = useTranslation();
  return (
    <Flex vertical gap={8}>
      {rows.map((r) => (
        <Card key={r.linkId} size="small">
          <Flex justify="space-between" gap={8} wrap align="center">
            <Link to={`/brokers/vendors/${r.id}`}>
              <Typography.Text strong style={{ overflowWrap: 'anywhere' }}>
                {r.firm}
              </Typography.Text>
            </Link>
            <Flex gap={4} wrap>
              <VendorTypeTag type={r.type} />
              <VendorStatusChip status={r.status} />
              {warnBlacklisted && r.blacklisted && (
                <BlacklistTag text={t('supply.links.broker_blacklisted')} />
              )}
            </Flex>
          </Flex>
          {r.since && (
            <Typography.Text type="secondary">
              {t('supply.links.since', { date: formatDate(r.since) })}
            </Typography.Text>
          )}
        </Card>
      ))}
    </Flex>
  );
}

/** Owner-broker links: a broker edits its owners; an owner sees its brokers (warning when one is blacklisted). */
export function LinksPanel({
  vendorId,
  type,
  canManage,
}: {
  vendorId: string;
  type: VendorType;
  canManage: boolean;
}) {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: supplyKey('vendor-links', vendorId),
    queryFn: async () => (await api.get<Links>(`/vendors/${vendorId}/owners`)).data,
  });
  const isBroker = type !== 'OWNER';
  const isOwner = type !== 'BROKER';
  return (
    <QueryState query={query} isEmpty={() => false}>
      {(d) => (
        <Flex vertical gap={16}>
          {isBroker &&
            (canManage ? (
              <OwnersForm
                key={d.owners.map((o) => o.linkId).join()}
                brokerId={vendorId}
                owners={d.owners}
              />
            ) : (
              <>
                <Typography.Title level={5}>{t('supply.links.owners')}</Typography.Title>
                {d.owners.length ? (
                  <LinkList rows={d.owners} />
                ) : (
                  <Alert type="info" showIcon message={t('supply.links.none_owners')} />
                )}
              </>
            ))}
          {isOwner && (
            <div>
              <Typography.Title level={5}>{t('supply.links.brokers')}</Typography.Title>
              {d.brokers.some((b) => b.blacklisted) && (
                <Alert
                  type="warning"
                  showIcon
                  icon={<WarningOutlined />}
                  message={t('supply.links.broker_blacklisted_banner')}
                  style={{ marginBottom: 8 }}
                />
              )}
              {d.brokers.length ? (
                <LinkList rows={d.brokers} warnBlacklisted />
              ) : (
                <Alert type="info" showIcon message={t('supply.links.none_brokers')} />
              )}
            </div>
          )}
        </Flex>
      )}
    </QueryState>
  );
}
