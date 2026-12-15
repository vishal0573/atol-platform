import { PlusOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Button, Card, Flex, Select, Space, Switch, Table, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { ListToolbar } from '@/components/ListToolbar';
import { QueryState } from '@/components/QueryState';
import { StatusChip } from '@/components/StatusChip';
import { useBp } from '@/hooks/useBp';
import { useListParams } from '@/hooks/useListParams';
import { useOptionLabel, useOptions } from '@/hooks/useOptions';
import { usePermission } from '@/hooks/usePermission';
import { formatDate } from '@/lib/dates';
import i18n from '@/i18n';
import {
  ENTITY_TYPES,
  STATUSES,
  entryStatusKey,
  useBlacklistList,
  type BlacklistEntry,
  type EntityType,
} from './api';
import { DetailDrawer } from './DetailDrawer';
import { RequestDrawer } from './RequestForm';

const reasonText = (e: BlacklistEntry) =>
  i18n.language === 'hi' && e.reason.labelHi ? e.reason.labelHi : e.reason.label;

/** W-BLK-01: risk register of blacklisted and suspended vendors, vehicles and drivers. */
export default function BlacklistPage() {
  const { t } = useTranslation();
  const kindOptions = useOptions('BLACKLIST_KIND');
  const kindLabel = useOptionLabel('BLACKLIST_KIND');
  const bp = useBp();
  const canRequest = usePermission('blacklist.request');
  const canApprove = usePermission('blacklist.approve');
  const [sp, setSp] = useSearchParams();
  const list = useListParams();
  const [requesting, setRequesting] = useState(false);
  const openId = sp.get('entry');
  const setOpen = (id: string | null) => {
    const n = new URLSearchParams(sp);
    if (id) n.set('entry', id);
    else n.delete('entry');
    setSp(n, { replace: true });
  };
  const preset = (() => {
    const type = sp.get('entityType') as EntityType | null;
    const id = sp.get('entityId');
    return type && id
      ? { entityType: type, entityId: id, label: sp.get('label') ?? undefined }
      : undefined;
  })();
  const [presetOpen, setPresetOpen] = useState(!!preset && canRequest);
  const { filters, setFilter } = list;
  const query = useBlacklistList({
    page: list.page,
    pageSize: list.pageSize,
    entityType: filters.entityType,
    kind: filters.kind,
    status: filters.status,
    pendingMine: filters.pendingMine === 'true' ? true : undefined,
  });

  const chip = (e: BlacklistEntry) => (
    <StatusChip entity="blacklist_entry" status={entryStatusKey(e) as 'requested'} />
  );

  return (
    <PageContainer title={t('blacklist.title')} content={t('blacklist.intro')}>
      <ListToolbar
        action={
          canRequest && (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setRequesting(true)}>
              {t('blacklist.request.open')}
            </Button>
          )
        }
      >
        <Select
          allowClear
          value={filters.status}
          onChange={(v) => setFilter('status', v)}
          placeholder={t('blacklist.filter.status')}
          aria-label={t('blacklist.filter.status')}
          style={{ width: 220 }}
          options={STATUSES.map((s) => ({
            value: s,
            label: t(`blacklist.status.${s}`),
          }))}
        />
        <Select
          allowClear
          value={filters.kind}
          onChange={(v) => setFilter('kind', v)}
          placeholder={t('blacklist.filter.kind')}
          aria-label={t('blacklist.filter.kind')}
          style={{ width: 170 }}
          options={kindOptions}
        />
        <Select
          allowClear
          value={filters.entityType}
          onChange={(v) => setFilter('entityType', v)}
          placeholder={t('blacklist.filter.entity')}
          aria-label={t('blacklist.filter.entity')}
          style={{ width: 170 }}
          options={ENTITY_TYPES.map((x) => ({ value: x, label: t(`blacklist.entity.${x}`) }))}
        />
        {canApprove && (
          <Space size={6}>
            <Switch
              size="small"
              checked={filters.pendingMine === 'true'}
              onChange={(c) => setFilter('pendingMine', c ? 'true' : undefined)}
              aria-label={t('blacklist.filter.pending_mine')}
            />
            <span>{t('blacklist.filter.pending_mine')}</span>
          </Space>
        )}
      </ListToolbar>

      <QueryState
        query={query}
        skeleton={{ variant: 'list' }}
        isEmpty={(d) => d.data.length === 0}
        empty={{
          filtered: list.isFiltered,
          onClearFilters: list.clear,
          title: list.isFiltered ? undefined : t('blacklist.empty'),
        }}
      >
        {(d) =>
          bp === 'xs' ? (
            <Flex vertical gap={8} data-testid="blacklist-cards">
              {d.data.map((e) => (
                <Card key={e.id} size="small" hoverable onClick={() => setOpen(e.id)}>
                  <Flex justify="space-between" gap={8} align="start">
                    <Typography.Text strong style={{ overflowWrap: 'anywhere' }}>
                      {e.entityLabel ?? t('common.dash')}
                    </Typography.Text>
                    {chip(e)}
                  </Flex>
                  <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                    {[t(`blacklist.entity.${e.entityType}`), kindLabel(e.kind), reasonText(e)].join(
                      ' · ',
                    )}
                  </Typography.Text>
                </Card>
              ))}
            </Flex>
          ) : (
            <Table<BlacklistEntry>
              size="small"
              rowKey="id"
              dataSource={d.data}
              scroll={{ x: 'max-content' }}
              loading={query.isFetching}
              onRow={(e) => ({ onClick: () => setOpen(e.id), style: { cursor: 'pointer' } })}
              pagination={{
                current: list.page,
                pageSize: list.pageSize,
                total: d.meta.total,
                showSizeChanger: false,
                onChange: list.onPageChange,
              }}
              columns={[
                {
                  title: t('blacklist.col.entity'),
                  render: (_v, e) => (
                    <Space direction="vertical" size={0}>
                      <Typography.Text strong>{e.entityLabel ?? t('common.dash')}</Typography.Text>
                      <Typography.Text type="secondary">
                        {t(`blacklist.entity.${e.entityType}`)}
                      </Typography.Text>
                    </Space>
                  ),
                },
                {
                  title: t('blacklist.col.kind'),
                  render: (_v, e) => kindLabel(e.kind),
                },
                { title: t('blacklist.col.status'), render: (_v, e) => chip(e) },
                { title: t('blacklist.col.reason'), render: (_v, e) => reasonText(e) },
                { title: t('blacklist.col.from'), render: (_v, e) => formatDate(e.effectiveFrom) },
                {
                  title: t('blacklist.col.until'),
                  render: (_v, e) => (e.until ? formatDate(e.until) : t('common.dash')),
                },
                { title: t('blacklist.col.requested_by'), render: (_v, e) => e.requestedBy.name },
                {
                  title: '',
                  render: (_v, e) => (
                    <Button
                      size="small"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setOpen(e.id);
                      }}
                    >
                      {t('blacklist.open')}
                    </Button>
                  ),
                },
              ]}
            />
          )
        }
      </QueryState>

      <DetailDrawer id={openId} onClose={() => setOpen(null)} />
      <RequestDrawer
        open={requesting || presetOpen}
        preset={requesting ? undefined : preset}
        onClose={() => {
          setRequesting(false);
          setPresetOpen(false);
        }}
        onCreated={(id) => setOpen(id)}
      />
    </PageContainer>
  );
}
