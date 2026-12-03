import { WarningOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Badge,
  Button,
  Card,
  Empty,
  Flex,
  Input,
  Segmented,
  Select,
  Space,
  Tag,
  Typography,
} from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { QueryState } from '@/components/QueryState';
import { StatusChip } from '@/components/StatusChip';
import { useLiveEvents } from '@/features/enquiries/live';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { usePermission } from '@/hooks/usePermission';
import { formatDateTime } from '@/lib/dates';
import { statusColours } from '@/theme';
import {
  CONVERSATION_STATUSES,
  useConversations,
  useWaConnected,
  waKeys,
  type Conversation,
} from './api';
import { usePendingCount } from '@/features/ratedrafts/api';
import { contactName, Thread } from './Thread';

const statusKey = (s: string) => s.toLowerCase() as 'new';

/** Shown when the WhatsApp integration is switched off or incomplete (no Meta credentials). */
export function WaDisabledBanner() {
  const { t } = useTranslation();
  const canSee = usePermission('wa.inbox');
  const status = useWaConnected(canSee);
  if (!canSee || !status.data || status.data.connected) return null;
  return (
    <Alert
      type="warning"
      showIcon
      style={{ marginBottom: 16 }}
      message={t('wa.disabled.title')}
      description={t('wa.disabled.body')}
    />
  );
}

function RateDraftsLink() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const count = usePendingCount(true);
  return (
    <Badge count={count.data ?? 0} size="small" overflowCount={99}>
      <Button onClick={() => navigate('/whatsapp/rate-drafts')}>{t('ratedrafts.nav')}</Button>
    </Badge>
  );
}

function Row({ c, active }: { c: Conversation; active: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const red = statusColours.red;
  return (
    <Card
      size="small"
      hoverable
      data-testid="wa-conversation"
      aria-current={active ? 'true' : undefined}
      onClick={() => navigate(`/whatsapp/${c.id}`)}
      style={{
        marginBottom: 8,
        cursor: 'pointer',
        borderColor: active ? statusColours.blue.solid : undefined,
      }}
    >
      <Flex justify="space-between" gap={8} align="start">
        <Typography.Text strong ellipsis style={{ minWidth: 0 }}>
          {contactName(c)}
        </Typography.Text>
        {c.unreadCount > 0 && (
          <Badge count={c.unreadCount} aria-label={t('wa.list.unread', { count: c.unreadCount })} />
        )}
      </Flex>
      <Typography.Paragraph type="secondary" ellipsis={{ rows: 1 }} style={{ margin: '2px 0 6px' }}>
        {c.lastMessage?.direction === 'OUT' ? `${t('wa.list.you')}: ` : ''}
        {c.lastMessage?.body ??
          (c.lastMessage
            ? t(`wa.msgtype.${c.lastMessage.type}`, { defaultValue: c.lastMessage.type })
            : '')}
      </Typography.Paragraph>
      <Space size={4} wrap>
        <StatusChip entity="whatsapp_conversation" status={statusKey(c.status) as 'new'} />
        {c.unknownContact && <Tag color="warning">{t('wa.unknown')}</Tag>}
        <Tag>{c.windowOpen ? t('wa.window.open') : t('wa.window.closed')}</Tag>
        {c.replyOverdue && (
          <Typography.Text strong style={{ color: red.text }}>
            <WarningOutlined /> {t('wa.list.overdue')}
          </Typography.Text>
        )}
      </Space>
      <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12, marginTop: 4 }}>
        {c.assignedTo?.name ?? t('wa.unassigned')}
        {c.lastMessageAt ? ` · ${formatDateTime(c.lastMessageAt)}` : ''}
      </Typography.Text>
    </Card>
  );
}

/** W-WAP-01: shared inbox. List and thread side by side from 1024 px, one pane at a time below. */
export default function WhatsAppInboxPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const qc = useQueryClient();
  const [scope, setScope] = useState<'all' | 'mine' | 'unread'>('all');
  const [status, setStatus] = useState<string>();
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search.trim(), 350);

  const params = {
    status,
    q: q || undefined,
    assignedTo: scope === 'mine' ? 'me' : undefined,
    unread: scope === 'unread' ? 'true' : undefined,
  };
  const list = useConversations(params);
  const refresh = () => void qc.invalidateQueries({ queryKey: waKeys.all });
  useLiveEvents(
    { 'wa.message': refresh, 'wa.conversation.updated': refresh, 'wa.message.status': refresh },
    refresh,
  );
  const items = list.data?.pages.flatMap((p) => p.data) ?? [];
  const filtered = !!status || !!q || scope !== 'all';

  return (
    <PageContainer title={t('wa.inbox.title')} extra={[<RateDraftsLink key="drafts" />]}>
      <WaDisabledBanner />
      <div className={`wa-inbox ${id ? 'wa-inbox--thread' : 'wa-inbox--list'}`}>
        <div className="wa-inbox__list">
          <Space direction="vertical" size={8} style={{ width: '100%', marginBottom: 8 }}>
            <Input.Search
              allowClear
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('wa.list.search')}
              aria-label={t('wa.list.search')}
            />
            <Segmented
              block
              value={scope}
              onChange={(v) => setScope(v as typeof scope)}
              options={[
                { value: 'all', label: t('wa.list.all') },
                { value: 'mine', label: t('wa.list.mine') },
                { value: 'unread', label: t('wa.list.unread_only') },
              ]}
              aria-label={t('wa.inbox.title')}
            />
            <Select
              allowClear
              style={{ width: '100%' }}
              value={status}
              onChange={setStatus}
              placeholder={t('wa.list.status')}
              aria-label={t('wa.list.status')}
              options={CONVERSATION_STATUSES.map((s) => ({
                value: s,
                label: t(`status.whatsapp_conversation.${statusKey(s)}`),
              }))}
            />
          </Space>
          <QueryState
            query={{ ...list, data: list.data ? items : undefined }}
            isEmpty={(d) => d.length === 0}
            empty={{
              filtered,
              onClearFilters: () => {
                setScope('all');
                setStatus(undefined);
                setSearch('');
              },
              title: filtered ? undefined : t('wa.list.empty'),
            }}
            skeleton={{ variant: 'list', rows: 5 }}
          >
            {(rows) => (
              <>
                {rows.map((c) => (
                  <Row key={c.id} c={c} active={c.id === id} />
                ))}
                {list.hasNextPage && (
                  <Button
                    block
                    onClick={() => void list.fetchNextPage()}
                    loading={list.isFetchingNextPage}
                  >
                    {t('wa.list.more')}
                  </Button>
                )}
              </>
            )}
          </QueryState>
        </div>
        <div className="wa-inbox__thread">
          {id ? (
            <Thread id={id} key={id} />
          ) : (
            <Card>
              <Empty description={t('wa.thread.pick')} />
            </Card>
          )}
        </div>
      </div>
    </PageContainer>
  );
}
