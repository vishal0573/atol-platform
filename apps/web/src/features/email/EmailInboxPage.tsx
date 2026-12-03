import { MailOutlined, RobotOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Empty,
  Flex,
  Input,
  Segmented,
  Select,
  Space,
  Typography,
} from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ListToolbar } from '@/components/ListToolbar';
import { QueryState } from '@/components/QueryState';
import { useLiveEvents } from '@/features/enquiries/live';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { usePermission } from '@/hooks/usePermission';
import { formatDateTime } from '@/lib/dates';
import { statusColours } from '@/theme';
import {
  EMAIL_CATEGORIES,
  THREAD_STATUSES,
  emailKeys,
  useAccounts,
  useThreads,
  type ThreadRow,
} from './api';
import { CategoryTag, senderLabel, SlaBadge, ThreadChips } from './bits';
import { ThreadView } from './ThreadView';

/** Shown when no mailbox is connected or one needs attention; history stays readable and manual work continues. */
export function MailboxBanner() {
  const { t } = useTranslation();
  const canConnect = usePermission('email.connect');
  const accounts = useAccounts();
  if (!accounts.data) return null;
  if (accounts.data.length === 0)
    return (
      <Alert
        type="warning"
        showIcon
        style={{ marginBottom: 16 }}
        message={t('email.disabled.none_title')}
        description={
          <>
            {t('email.disabled.none_body')}{' '}
            {canConnect && <Link to="/email/accounts">{t('email.disabled.connect_link')}</Link>}
          </>
        }
      />
    );
  const bad = accounts.data.filter((a) => a.isActive && a.status !== 'CONNECTED');
  if (bad.length === 0) return null;
  return (
    <Alert
      type="warning"
      showIcon
      style={{ marginBottom: 16 }}
      message={t('email.disabled.reconnect_title')}
      description={
        <>
          {t('email.disabled.reconnect_body', { list: bad.map((a) => a.address).join(', ') })}{' '}
          {canConnect && <Link to="/email/accounts">{t('email.disabled.connect_link')}</Link>}
        </>
      }
    />
  );
}

function Row({ th, active }: { th: ThreadRow; active: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  const go = () => navigate({ pathname: `/email/${th.id}`, search: sp.toString() });
  return (
    <Card
      size="small"
      hoverable
      data-testid="email-thread-row"
      aria-current={active ? 'true' : undefined}
      tabIndex={0}
      role="button"
      onClick={go}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          go();
        }
      }}
      style={{
        marginBottom: 8,
        cursor: 'pointer',
        borderColor: active ? statusColours.blue.solid : undefined,
      }}
    >
      <Flex justify="space-between" gap={8} align="start">
        <Typography.Text strong ellipsis style={{ minWidth: 0 }}>
          {senderLabel(th)}
        </Typography.Text>
        <Typography.Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
          {th.lastMessageAt ? formatDateTime(th.lastMessageAt) : ''}
        </Typography.Text>
      </Flex>
      <Typography.Text ellipsis style={{ display: 'block' }}>
        {th.subject}
      </Typography.Text>
      {th.summary && (
        <Typography.Paragraph
          type="secondary"
          ellipsis={{ rows: 1 }}
          style={{ margin: '2px 0 4px' }}
        >
          <RobotOutlined aria-label={t('ai.suggestion.label')} /> {th.summary}
        </Typography.Paragraph>
      )}
      <Space size={4} wrap style={{ marginTop: 4 }}>
        <ThreadChips thread={th} />
        <SlaBadge thread={th} />
        <CategoryTag category={th.aiCategory} byUser={th.categoryByUser} />
      </Space>
      <Typography.Text type="secondary" style={{ display: 'block', fontSize: 12, marginTop: 4 }}>
        {th.assignedTo?.name ?? t('email.unassigned')}
        {th.client ? ` · ${th.client.name}` : ''}
        {th.messageCount > 1 ? ` · ${t('email.list.messages', { count: th.messageCount })}` : ''}
      </Typography.Text>
    </Card>
  );
}

/** W-EML-01 / 02: shared inbox. List and thread side by side from 1024 px, one pane at a time below. */
export default function EmailInboxPage() {
  const { t } = useTranslation();
  const { id } = useParams();
  const qc = useQueryClient();
  const [sp, setSp] = useSearchParams();
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search.trim(), 350);
  const accounts = useAccounts();

  const scope = sp.get('scope') ?? 'all';
  const status = sp.get('status') ?? undefined;
  const category = sp.get('category') ?? undefined;
  const accountId = sp.get('account') ?? undefined;
  const owner = sp.get('owner') ?? undefined;
  const overdue = sp.get('overdue') === 'true';
  const urgent = sp.get('urgent') === 'true';
  const setParam = (k: string, v: string | undefined) =>
    setSp(
      (prev) => {
        const n = new URLSearchParams(prev);
        if (v) n.set(k, v);
        else n.delete(k);
        return n;
      },
      { replace: true },
    );

  const params = {
    status,
    category,
    accountId,
    overdue: overdue || undefined,
    urgent: urgent || undefined,
    assignedTo: owner ?? (scope === 'mine' ? 'me' : scope === 'none' ? 'none' : undefined),
    q: q.length >= 2 ? q : undefined,
  };
  const list = useThreads(params);
  const refresh = () => void qc.invalidateQueries({ queryKey: emailKeys.all });
  useLiveEvents({ 'email.received': refresh, 'email.assigned': refresh }, refresh);
  const items = list.data?.pages.flatMap((p) => p.data) ?? [];
  const filtered = !!(
    status ||
    category ||
    accountId ||
    owner ||
    overdue ||
    urgent ||
    q ||
    scope !== 'all'
  );
  const clear = () => {
    setSp({}, { replace: true });
    setSearch('');
  };

  return (
    <PageContainer title={t('email.inbox.title')}>
      <MailboxBanner />
      <div className={`eml-inbox ${id ? 'eml-inbox--thread' : 'eml-inbox--list'}`}>
        <div className="eml-inbox__list">
          <Space direction="vertical" size={8} style={{ width: '100%', marginBottom: 8 }}>
            <Input.Search
              allowClear
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('email.list.search')}
              aria-label={t('email.list.search')}
            />
            <Segmented
              block
              value={scope}
              onChange={(v) => setParam('scope', v === 'all' ? undefined : String(v))}
              aria-label={t('email.inbox.title')}
              options={[
                { value: 'all', label: t('email.list.all') },
                { value: 'mine', label: t('email.list.mine') },
                { value: 'none', label: t('email.list.unassigned') },
              ]}
            />
            <ListToolbar>
              <Select
                allowClear
                value={status}
                onChange={(v) => setParam('status', v)}
                placeholder={t('email.list.status')}
                aria-label={t('email.list.status')}
                options={THREAD_STATUSES.map((s) => ({
                  value: s,
                  label: t(`status.email_thread.${s.toLowerCase()}`),
                }))}
              />
              <Select
                allowClear
                value={category}
                onChange={(v) => setParam('category', v)}
                placeholder={t('email.list.category')}
                aria-label={t('email.list.category')}
                options={EMAIL_CATEGORIES.map((c) => ({
                  value: c,
                  label: t(`email.category.${c.toLowerCase()}`),
                }))}
              />
              {(accounts.data?.length ?? 0) > 1 && (
                <Select
                  allowClear
                  value={accountId}
                  onChange={(v) => setParam('account', v)}
                  placeholder={t('email.list.mailbox')}
                  aria-label={t('email.list.mailbox')}
                  options={(accounts.data ?? []).map((a) => ({ value: a.id, label: a.address }))}
                />
              )}
            </ListToolbar>
            <Space wrap size={12}>
              <Checkbox
                checked={overdue}
                onChange={(e) => setParam('overdue', e.target.checked ? 'true' : undefined)}
              >
                {t('email.list.overdue')}
              </Checkbox>
              <Checkbox
                checked={urgent}
                onChange={(e) => setParam('urgent', e.target.checked ? 'true' : undefined)}
              >
                {t('email.list.urgent')}
              </Checkbox>
            </Space>
          </Space>
          <QueryState
            query={{ ...list, data: list.data ? items : undefined }}
            isEmpty={(d) => d.length === 0}
            empty={{
              filtered,
              onClearFilters: clear,
              title: filtered ? undefined : t('email.list.empty'),
            }}
            skeleton={{ variant: 'list', rows: 5 }}
          >
            {(rows) => (
              <>
                {rows.map((th) => (
                  <Row key={th.id} th={th} active={th.id === id} />
                ))}
                {list.hasNextPage && (
                  <Button
                    block
                    onClick={() => void list.fetchNextPage()}
                    loading={list.isFetchingNextPage}
                  >
                    {t('email.list.more')}
                  </Button>
                )}
              </>
            )}
          </QueryState>
        </div>
        <div className="eml-inbox__thread">
          {id ? (
            <ThreadView id={id} key={id} />
          ) : (
            <Card>
              <Empty
                image={<MailOutlined style={{ fontSize: 32 }} />}
                description={t('email.thread.pick')}
              />
            </Card>
          )}
        </div>
      </div>
    </PageContainer>
  );
}
