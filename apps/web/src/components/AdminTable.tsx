import { ProTable, type ProColumns } from '@ant-design/pro-components';
import { Card, Flex, List, Typography } from 'antd';
import { useMemo, type ReactNode } from 'react';
import type { EmptyStateProps } from './EmptyState';
import { QueryState, type QueryLike } from './QueryState';
import { useBp } from '@/hooks/useBp';

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

/** `{data, meta}` list envelope of the API (doc 03 s2). `meta` is omitted for unpaged lists. */
export interface Paged<T> {
  data: T[];
  meta?: PageMeta;
}

export interface AdminColumn<T> {
  key: string;
  title: ReactNode;
  render: (row: T) => ReactNode;
  /** Different content for the table cell (cards use `render`). */
  renderTable?: (row: T) => ReactNode;
  /** Card layout only (merged into another column in the table). */
  hideInTable?: boolean;
  /** Leave this column out of the phone card, always or for rows that have nothing to show (no empty rows). */
  hideInCard?: boolean | ((row: T) => boolean);
  /** 1 = always, 2 = from md, 3 = from lg (design 08 s1.4). Default 1. */
  priority?: 1 | 2 | 3;
  /** Role in the card layout used on phones. */
  card?: 'title' | 'badge' | 'actions';
  width?: number;
  align?: 'left' | 'right' | 'center';
}

export interface AdminTableProps<T> {
  query: QueryLike<Paged<T>>;
  columns: AdminColumn<T>[];
  rowKey: (row: T) => string;
  page?: number;
  pageSize?: number;
  onPageChange?: (page: number, pageSize: number) => void;
  empty?: EmptyStateProps;
  /** Open the row (tap on a card, click on a row). */
  onRowClick?: (row: T) => void;
  /** Extra class per row / card (for example an overdue highlight). */
  rowClassName?: (row: T) => string;
  ariaLabel?: string;
}

const maxPriority: Record<string, number> = { xs: 1, sm: 1, md: 2, lg: 3, xl: 3 };

/**
 * ProTable fed by a TanStack query, with the loading / empty / error / forbidden states of
 * QueryState and the responsive strategy of design 08 s1.4: columns by priority, and a card list
 * on phones.
 */
export function AdminTable<T extends object>({
  query,
  columns,
  rowKey,
  page = 1,
  pageSize = 25,
  onPageChange,
  empty,
  onRowClick,
  rowClassName,
  ariaLabel,
}: AdminTableProps<T>) {
  const bp = useBp();

  const tableColumns = useMemo<ProColumns<T>[]>(
    () =>
      columns
        .filter(
          (c) =>
            !c.hideInTable && (c.card === 'actions' || (c.priority ?? 1) <= (maxPriority[bp] ?? 1)),
        )
        .map((c) => ({
          key: c.key,
          title: c.title,
          width: c.width,
          align: c.align,
          render: (_: unknown, row: T) => (c.renderTable ?? c.render)(row),
        })),
    [columns, bp],
  );

  return (
    <QueryState
      query={query}
      isEmpty={(d) => d.data.length === 0}
      empty={empty}
      skeleton={{ variant: 'list' }}
    >
      {(d) => {
        const total = d.meta?.total ?? d.data.length;
        const pagination =
          total > pageSize || page > 1
            ? {
                current: page,
                pageSize,
                total,
                showSizeChanger: false,
                onChange: onPageChange,
              }
            : false;
        if (bp === 'xs') {
          return (
            <List
              aria-label={ariaLabel}
              dataSource={d.data}
              pagination={pagination ? { ...pagination, size: 'small', simple: true } : false}
              renderItem={(row) => (
                <CardRow
                  key={rowKey(row)}
                  row={row}
                  columns={columns}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={rowClassName?.(row)}
                />
              )}
            />
          );
        }
        return (
          <ProTable<T>
            aria-label={ariaLabel}
            rowKey={rowKey}
            rowClassName={rowClassName ? (row) => rowClassName(row) : undefined}
            columns={tableColumns}
            dataSource={d.data}
            search={false}
            options={false}
            toolBarRender={false}
            pagination={pagination}
            scroll={{ x: 'max-content' }}
            cardProps={{ bodyStyle: { padding: 0 } }}
            onRow={
              onRowClick
                ? (row) => ({ onClick: () => onRowClick(row), style: { cursor: 'pointer' } })
                : undefined
            }
          />
        );
      }}
    </QueryState>
  );
}

function CardRow<T>({
  row,
  columns,
  onClick,
  className,
}: {
  row: T;
  columns: AdminColumn<T>[];
  onClick?: () => void;
  className?: string;
}) {
  const title = columns.find((c) => c.card === 'title');
  const badge = columns.find((c) => c.card === 'badge');
  const actions = columns.find((c) => c.card === 'actions');
  const rest = columns.filter(
    (c) => !c.card && !(typeof c.hideInCard === 'function' ? c.hideInCard(row) : c.hideInCard),
  );
  return (
    <Card
      size="small"
      className={className}
      style={{ marginBottom: 8, cursor: onClick ? 'pointer' : undefined }}
      onClick={onClick}
    >
      <Flex justify="space-between" align="start" gap={8}>
        <Typography.Text strong style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
          {title?.render(row)}
        </Typography.Text>
        {badge?.render(row)}
      </Flex>
      <Flex vertical gap={2} style={{ marginTop: 8 }}>
        {rest.map((c) => (
          <Flex key={c.key} gap={8} align="baseline">
            {c.title ? (
              <Typography.Text type="secondary" style={{ flex: 'none' }}>
                {c.title}:
              </Typography.Text>
            ) : null}
            <span style={{ overflowWrap: 'anywhere', minWidth: 0, flex: 1 }}>{c.render(row)}</span>
          </Flex>
        ))}
      </Flex>
      {actions && (
        <Flex style={{ marginTop: 8 }} onClick={(e) => e.stopPropagation()} role="group">
          {actions.render(row)}
        </Flex>
      )}
    </Card>
  );
}
