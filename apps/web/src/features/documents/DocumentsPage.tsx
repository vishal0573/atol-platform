import { DownloadOutlined, ShareAltOutlined, UploadOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import { Button, Select, Space, Switch, Tag } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { ListToolbar } from '@/components/ListToolbar';
import { useVendorSearch } from '@/features/placements/api';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useOptionLabel, useOptions } from '@/hooks/useOptions';
import { formatDate } from '@/lib/dates';
import { formatBytes } from '@/lib/upload';
import { useDocuments, type DocType, type DocumentRow } from './api';
import { DocumentDrawer, useDocumentLinks } from './DocumentDrawer';
import { UploadDrawer } from './UploadDrawer';
import { ExpiryTag } from './ui';

const EXPIRY_OPTIONS = [0, 30, 60, 90] as const;

/** W-MST-08 / D-DOC: documents in my scope; upload, find, open and share by short-lived signed link. */
export default function DocumentsPage() {
  const { t } = useTranslation();
  const docTypes = useOptions('DOC_TYPE');
  const docLabel = useOptionLabel('DOC_TYPE');
  const navigate = useNavigate();
  const { id } = useParams();
  const [page, setPage] = useState(1);
  const [docType, setDocType] = useState<DocType>();
  const [vendorId, setVendorId] = useState<string>();
  const [expiring, setExpiring] = useState<number>();
  const [archived, setArchived] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [vq, setVq] = useState('');
  const vendors = useVendorSearch(useDebouncedValue(vq, 300));
  const links = useDocumentLinks();

  const filters = {
    docType,
    vendorId,
    expiringInDays: expiring,
    includeArchived: archived || undefined,
  };
  const list = useDocuments({ ...filters, page, pageSize: 25 });
  const isFiltered = !!docType || !!vendorId || expiring !== undefined || archived;
  const reset = () => {
    setDocType(undefined);
    setVendorId(undefined);
    setExpiring(undefined);
    setArchived(false);
    setPage(1);
  };
  const upd =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setPage(1);
    };

  const columns: AdminColumn<DocumentRow>[] = [
    {
      key: 'title',
      title: t('documents.field.title'),
      card: 'title',
      render: (d) => d.title,
    },
    {
      key: 'type',
      title: t('documents.field.type'),
      card: 'badge',
      render: (d) => <Tag>{docLabel(d.docType)}</Tag>,
    },
    {
      key: 'belongs',
      title: t('documents.field.belongs'),
      priority: 2,
      render: (d) =>
        d.vendorId
          ? t('documents.owner.vendor')
          : d.clientId
            ? t('documents.owner.client')
            : t('documents.owner.none'),
    },
    {
      key: 'exp',
      title: t('documents.field.expires'),
      hideInCard: (d) => !d.expiresOn,
      render: (d) =>
        d.expiresOn ? (
          <Space size={4} wrap>
            {formatDate(d.expiresOn)}
            <ExpiryTag expiresOn={d.expiresOn} />
          </Space>
        ) : (
          '-'
        ),
    },
    {
      key: 'file',
      title: t('documents.field.file'),
      priority: 3,
      render: (d) => `${d.file.fileName} (${formatBytes(d.file.sizeBytes)})`,
    },
    {
      key: 'added',
      title: t('documents.field.added'),
      priority: 3,
      render: (d) => formatDate(d.createdAt),
    },
    {
      key: 'act',
      title: '',
      card: 'actions',
      render: (d) =>
        d.archivedAt ? (
          <Tag>{t('documents.archived_tag')}</Tag>
        ) : (
          <Space>
            <Button
              size="small"
              icon={<DownloadOutlined />}
              onClick={() => void links.open(d)}
              aria-label={`${t('documents.open')}: ${d.title}`}
            >
              {t('documents.open')}
            </Button>
            <Button
              size="small"
              icon={<ShareAltOutlined />}
              onClick={() => void links.share(d)}
              aria-label={`${t('documents.share.action')}: ${d.title}`}
            >
              {t('documents.share.action')}
            </Button>
          </Space>
        ),
    },
  ];

  return (
    <PageContainer
      title={t('documents.title')}
      extra={[
        <Button
          key="up"
          type="primary"
          icon={<UploadOutlined />}
          onClick={() => setUploading(true)}
        >
          {t('documents.upload.open')}
        </Button>,
      ]}
    >
      <ListToolbar>
        <Select
          allowClear
          style={{ minWidth: 180 }}
          placeholder={t('documents.field.type')}
          aria-label={t('documents.field.type')}
          value={docType}
          onChange={upd(setDocType)}
          options={docTypes}
        />
        <Select
          allowClear
          showSearch
          filterOption={false}
          style={{ minWidth: 220 }}
          placeholder={t('documents.field.vendor')}
          aria-label={t('documents.field.vendor')}
          value={vendorId}
          onSearch={setVq}
          onChange={upd(setVendorId)}
          options={(vendors.data ?? []).map((v) => ({ value: v.id, label: v.firm }))}
        />
        <Select
          allowClear
          style={{ minWidth: 180 }}
          placeholder={t('documents.filter.expiry')}
          aria-label={t('documents.filter.expiry')}
          value={expiring}
          onChange={upd(setExpiring)}
          options={EXPIRY_OPTIONS.map((n) => ({
            value: n,
            label:
              n === 0 ? t('documents.filter.expired') : t('documents.filter.within', { count: n }),
          }))}
        />
        <Space>
          <Switch
            checked={archived}
            onChange={upd(setArchived)}
            aria-label={t('documents.filter.archived')}
          />
          <span>{t('documents.filter.archived')}</span>
        </Space>
      </ListToolbar>
      <AdminTable<DocumentRow>
        ariaLabel={t('documents.title')}
        query={list}
        columns={columns}
        rowKey={(d) => d.id}
        page={page}
        pageSize={25}
        onPageChange={(p) => setPage(p)}
        onRowClick={(d) => navigate(`/documents/${d.id}`)}
        empty={{
          filtered: isFiltered,
          onClearFilters: reset,
          title: isFiltered ? undefined : t('documents.empty'),
          action: isFiltered ? undefined : (
            <Button type="primary" icon={<UploadOutlined />} onClick={() => setUploading(true)}>
              {t('documents.upload.open')}
            </Button>
          ),
        }}
      />
      <DocumentDrawer id={id} onClose={() => navigate('/documents')} />
      {uploading && <UploadDrawer open onClose={() => setUploading(false)} />}
      {links.modal}
    </PageContainer>
  );
}
