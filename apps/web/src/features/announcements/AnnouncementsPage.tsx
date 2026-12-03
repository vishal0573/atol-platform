import { NotificationOutlined, PaperClipOutlined, PlusOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Button, Segmented, Space, Switch, Tag } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { ListToolbar } from '@/components/ListToolbar';
import { usePermission } from '@/hooks/usePermission';
import { formatDateTime } from '@/lib/dates';
import { AnnouncementDrawer } from './AnnouncementDrawer';
import { ComposeDrawer } from './ComposeDrawer';
import { ReadReceiptsDrawer } from './ReadReceipts';
import { useFeed, useManageList, type FeedItem, type ManageView } from './api';

/** W-ANN-01 / T-ANN-01: announcements addressed to me, and for senders the history with read receipts. */
export default function AnnouncementsPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { id } = useParams();
  const canSend = usePermission('announce.send');
  const [tab, setTab] = useState<'inbox' | 'sent'>('inbox');
  const [unread, setUnread] = useState(false);
  const [page, setPage] = useState(1);
  const [composing, setComposing] = useState(false);
  const [receipts, setReceipts] = useState<{ id: string; title: string } | null>(null);

  const feed = useFeed({ page, pageSize: 25, unread: unread || undefined });
  const manage = useManageList({ page, pageSize: 25 }, canSend && tab === 'sent');

  const inboxColumns: AdminColumn<FeedItem>[] = [
    {
      key: 'title',
      title: t('announcements.col.title'),
      card: 'title',
      render: (r) => (
        <span style={{ fontWeight: r.read ? 400 : 600 }}>
          {r.title}
          {r.hasAttachment && (
            <PaperClipOutlined
              aria-label={t('announcements.attachment')}
              style={{ marginInlineStart: 6 }}
            />
          )}
        </span>
      ),
    },
    {
      key: 'read',
      title: t('announcements.col.state'),
      card: 'badge',
      render: (r) =>
        r.read ? (
          <Tag>{t('announcements.read')}</Tag>
        ) : (
          <Tag color="blue">
            {r.requireRead ? t('announcements.must_read') : t('announcements.new')}
          </Tag>
        ),
    },
    {
      key: 'at',
      title: t('announcements.col.published'),
      priority: 2,
      render: (r) => (r.publishedAt ? formatDateTime(r.publishedAt) : '-'),
    },
  ];

  const sentColumns: AdminColumn<ManageView>[] = [
    { key: 'title', title: t('announcements.col.title'), card: 'title', render: (r) => r.title },
    {
      key: 'status',
      title: t('announcements.col.status'),
      card: 'badge',
      render: (r) => <Tag>{t(`announcements.status.${r.status.toLowerCase()}`)}</Tag>,
    },
    {
      key: 'at',
      title: t('announcements.col.published'),
      render: (r) => formatDateTime(r.publishedAt ?? r.publishAt),
    },
    {
      key: 'rc',
      title: t('announcements.col.recipients'),
      priority: 2,
      render: (r) => r.recipientCount,
    },
    {
      key: 'hi',
      title: t('announcements.col.hindi'),
      priority: 2,
      render: (r) =>
        r.titleHi && r.bodyHi
          ? t('announcements.manage.has_hindi')
          : t('announcements.manage.no_hindi'),
    },
    {
      key: 'act',
      title: '',
      card: 'actions',
      render: (r) => (
        <Button
          size="small"
          disabled={r.status === 'SCHEDULED'}
          onClick={() => setReceipts({ id: r.id, title: r.title })}
        >
          {t('announcements.reads.open')}
        </Button>
      ),
    },
  ];

  const open = (rowId: string) => navigate(`/announcements/${rowId}`);

  return (
    <PageContainer
      title={t('announcements.title')}
      extra={
        canSend
          ? [
              <Button
                key="new"
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => setComposing(true)}
              >
                {t('announcements.compose.open')}
              </Button>,
            ]
          : undefined
      }
    >
      <ListToolbar>
        {canSend && (
          <Segmented
            value={tab}
            onChange={(v) => {
              setTab(v as 'inbox' | 'sent');
              setPage(1);
            }}
            options={[
              {
                value: 'inbox',
                label: t('announcements.tab.inbox'),
                icon: <NotificationOutlined />,
              },
              { value: 'sent', label: t('announcements.tab.sent') },
            ]}
            aria-label={t('announcements.title')}
          />
        )}
        {tab === 'inbox' && (
          <Space>
            <Switch
              checked={unread}
              onChange={(v) => {
                setUnread(v);
                setPage(1);
              }}
              aria-label={t('announcements.unread_only')}
            />
            <span>{t('announcements.unread_only')}</span>
          </Space>
        )}
      </ListToolbar>
      {tab === 'inbox' ? (
        <AdminTable<FeedItem>
          ariaLabel={t('announcements.tab.inbox')}
          query={feed}
          columns={inboxColumns}
          rowKey={(r) => r.id}
          page={page}
          pageSize={25}
          onPageChange={(p) => setPage(p)}
          onRowClick={(r) => open(r.id)}
          empty={{
            filtered: unread,
            onClearFilters: () => setUnread(false),
            title: unread ? undefined : t('announcements.empty'),
          }}
        />
      ) : (
        <AdminTable<ManageView>
          ariaLabel={t('announcements.tab.sent')}
          query={manage}
          columns={sentColumns}
          rowKey={(r) => r.id}
          page={page}
          pageSize={25}
          onPageChange={(p) => setPage(p)}
          onRowClick={(r) => open(r.id)}
          empty={{ title: t('announcements.empty_sent') }}
        />
      )}
      <AnnouncementDrawer
        id={id}
        canManage={canSend}
        onClose={() => navigate('/announcements')}
        onReceipts={(rid, title) => setReceipts({ id: rid, title })}
      />
      {canSend && <ComposeDrawer open={composing} onClose={() => setComposing(false)} />}
      <ReadReceiptsDrawer
        id={receipts?.id ?? null}
        title={receipts?.title}
        onClose={() => setReceipts(null)}
      />
    </PageContainer>
  );
}
