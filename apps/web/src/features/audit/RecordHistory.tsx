import { HistoryOutlined } from '@ant-design/icons';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Button, Drawer, Flex, Timeline, Typography } from 'antd';
import dayjs from 'dayjs';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api/axios';
import { QueryState } from '@/components/QueryState';
import { useBp } from '@/hooks/useBp';
import { usePermission } from '@/hooks/usePermission';
import type { AuditAction, AuditEntry, AuditPageData } from './api';
import { DiffView } from './DiffView';

/** Records that have a history screen (US-M14-06); the server accepts the same names. */
export type HistoryEntity = 'Vendor' | 'Client' | 'Enquiry' | 'Placement' | 'Quote' | 'Task';

const PAGE = 20;

async function fetchHistory(entity: HistoryEntity, id: string, cursor: string | undefined) {
  return (
    await api.get<AuditPageData>(`/audit/records/${entity}/${id}`, {
      params: { limit: PAGE, cursor },
    })
  ).data;
}

/** Timeline of one record: who, when, and old -> new values; confidential values stay masked by the server. */
export function RecordHistoryPanel({ entity, id }: { entity: HistoryEntity; id: string }) {
  const { t } = useTranslation();
  const query = useInfiniteQuery({
    queryKey: ['audit', 'record', entity, id],
    queryFn: ({ pageParam }) => fetchHistory(entity, id, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });
  const rows: AuditEntry[] = query.data?.pages.flatMap((p) => p.data) ?? [];
  return (
    <QueryState
      query={query}
      isEmpty={() => rows.length === 0}
      empty={{ title: t('audit.history.empty') }}
      skeleton={{ variant: 'list' }}
    >
      {() => (
        <Flex vertical gap={12}>
          <Timeline
            items={rows.map((r) => ({
              key: r.id,
              children: (
                <Flex vertical gap={4}>
                  <Typography.Text strong>
                    {t(`audit.action.${r.action as AuditAction}`)}
                    {' · '}
                    {r.actorName ?? t('common.dash')}
                  </Typography.Text>
                  <Typography.Text type="secondary">
                    {dayjs(r.at).format('DD MMM YYYY, HH:mm')}
                    {r.reason ? ` · ${r.reason}` : ''}
                  </Typography.Text>
                  <DiffView entry={r} />
                </Flex>
              ),
            }))}
          />
          {query.hasNextPage ? (
            <Button loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
              {t('audit.load_more')}
            </Button>
          ) : (
            <Typography.Text type="secondary">{t('audit.end')}</Typography.Text>
          )}
        </Flex>
      )}
    </QueryState>
  );
}

/** "History" button + drawer for a record detail page; hidden without `audit.record_history`. */
export function RecordHistoryButton({ entity, id }: { entity: HistoryEntity; id: string }) {
  const { t } = useTranslation();
  const bp = useBp();
  const can = usePermission('audit.record_history');
  const [open, setOpen] = useState(false);
  if (!can) return null;
  return (
    <>
      <Button icon={<HistoryOutlined />} onClick={() => setOpen(true)}>
        {t('audit.history.button')}
      </Button>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title={t('audit.history.title')}
        width={bp === 'xs' ? '100%' : 640}
        destroyOnHidden
      >
        <RecordHistoryPanel entity={entity} id={id} />
      </Drawer>
    </>
  );
}
