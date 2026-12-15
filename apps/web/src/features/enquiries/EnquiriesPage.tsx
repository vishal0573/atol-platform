import { CopyOutlined, PlusOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Button, Checkbox, Input, Select } from 'antd';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { ListToolbar } from '@/components/ListToolbar';
import { toOptions } from '@/features/org/ui';
import { useListParams } from '@/hooks/useListParams';
import { useOptionLabel, useOptions } from '@/hooks/useOptions';
import { usePermission } from '@/hooks/usePermission';
import { formatDateTime } from '@/lib/dates';
import {
  ENQUIRY_STATUSES,
  POLL_MS,
  enquiryStatusKey,
  useBranchLookup,
  useEnquiryList,
  type Enquiry,
} from './api';
import { useCopyAndEdit } from './copy';
import { useRequirementLive } from './live';
import { ClientSelect } from './pickers';
import { EnquiryStatus, PriorityTag, routeSummary } from './shared';

/** W-ENQ-01: enquiry register with status, type, branch, client and rate-not-updated filters. */
export default function EnquiriesPage() {
  const { t } = useTranslation();
  const typeOptions = useOptions('ENQUIRY_TYPE');
  const typeLabel = useOptionLabel('ENQUIRY_TYPE');
  const navigate = useNavigate();
  const canCreate = usePermission('enquiries.create');
  const copier = useCopyAndEdit();
  const lp = useListParams();
  const branches = useBranchLookup();
  const { connected } = useRequirementLive();
  const query = useEnquiryList(lp.params, connected ? false : POLL_MS);

  const columns: AdminColumn<Enquiry>[] = [
    {
      key: 'number',
      title: t('enq.field.number'),
      card: 'title',
      render: (e) => <Link to={`/enquiries/${e.id}`}>{e.number}</Link>,
    },
    {
      key: 'status',
      title: t('enq.field.status'),
      card: 'badge',
      render: (e) => <EnquiryStatus e={e} />,
    },
    {
      key: 'type',
      title: t('enq.field.type'),
      priority: 2,
      render: (e) => (
        <span>
          {typeLabel(e.type)} <PriorityTag priority={e.priority} />
        </span>
      ),
    },
    { key: 'client', title: t('enq.field.client'), render: (e) => e.client.name },
    {
      key: 'route',
      title: t('enq.field.route'),
      priority: 1,
      render: (e) =>
        routeSummary(e, (n) => t('enq.list.more_lanes', { count: n })) || t('common.dash'),
    },
    {
      key: 'qty',
      title: t('enq.field.vehicles'),
      priority: 2,
      align: 'right',
      render: (e) => e.totalQty || t('common.dash'),
    },
    {
      key: 'deadline',
      title: t('enq.field.quote_deadline'),
      priority: 3,
      render: (e) => (e.quoteDeadlineAt ? formatDateTime(e.quoteDeadlineAt) : t('common.dash')),
    },
    { key: 'branch', title: t('enq.field.branch'), priority: 3, render: (e) => e.branch.name },
    { key: 'owner', title: t('enq.field.owner'), priority: 3, render: (e) => e.owner.name },
    ...(canCreate
      ? [
          {
            key: 'actions',
            title: t('enq.field.actions'),
            render: (e: Enquiry) => (
              <Button
                size="small"
                icon={<CopyOutlined />}
                disabled={copier.pending}
                aria-label={t('enq.action.copy_named', { number: e.number })}
                onClick={(ev) => {
                  ev.stopPropagation();
                  void copier.copy(e.id);
                }}
              >
                {t('enq.action.copy')}
              </Button>
            ),
          } satisfies AdminColumn<Enquiry>,
        ]
      : []),
  ];

  const newButton = canCreate ? (
    <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/enquiries/new')}>
      {t('enq.action.new')}
    </Button>
  ) : undefined;

  const statusFilter = lp.filters.status?.split(',').filter(Boolean) ?? [];

  return (
    <PageContainer title={t('enq.list.title')}>
      <ListToolbar action={newButton}>
        <Input.Search
          allowClear
          value={lp.search}
          onChange={(e) => lp.setSearch(e.target.value)}
          placeholder={t('enq.list.search')}
          aria-label={t('enq.list.search')}
          style={{ width: 240 }}
        />
        <Select
          mode="multiple"
          allowClear
          maxTagCount="responsive"
          value={statusFilter}
          onChange={(v: string[]) => lp.setFilter('status', v.length ? v.join(',') : undefined)}
          options={ENQUIRY_STATUSES.map((s) => ({
            value: s,
            label: t(`status.enquiry.${enquiryStatusKey(s)}`),
          }))}
          placeholder={t('enq.field.status')}
          aria-label={t('enq.field.status')}
          style={{ width: 200 }}
        />
        <Select
          allowClear
          value={lp.filters.type}
          onChange={(v) => lp.setFilter('type', v)}
          options={typeOptions}
          placeholder={t('enq.field.type')}
          aria-label={t('enq.field.type')}
          style={{ width: 170 }}
        />
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          value={lp.filters.branchId}
          onChange={(v) => lp.setFilter('branchId', v)}
          options={toOptions(branches.data)}
          placeholder={t('enq.field.branch')}
          aria-label={t('enq.field.branch')}
          style={{ width: 170 }}
        />
        <div style={{ minWidth: 200 }}>
          <ClientSelect value={lp.filters.clientId} onChange={(v) => lp.setFilter('clientId', v)} />
        </div>
        <Checkbox
          checked={lp.filters.rateNotUpdated === 'true'}
          onChange={(e) => lp.setFilter('rateNotUpdated', e.target.checked ? 'true' : undefined)}
        >
          {t('enq.list.rate_not_updated_only')}
        </Checkbox>
      </ListToolbar>
      <AdminTable
        ariaLabel={t('enq.list.title')}
        query={query}
        columns={columns}
        rowKey={(e) => e.id}
        page={lp.page}
        pageSize={lp.pageSize}
        onPageChange={lp.onPageChange}
        onRowClick={(e) => navigate(`/enquiries/${e.id}`)}
        empty={{
          filtered: lp.isFiltered,
          onClearFilters: lp.clear,
          title: lp.isFiltered ? undefined : t('enq.list.empty'),
          action: !lp.isFiltered ? newButton : undefined,
        }}
      />
    </PageContainer>
  );
}
