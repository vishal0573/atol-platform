import { PhoneOutlined, PlayCircleOutlined, PlusOutlined, RedoOutlined } from '@ant-design/icons';
import { PageContainer } from '@ant-design/pro-components';
import {
  Button,
  Card,
  Col,
  Flex,
  Input,
  Modal,
  Row,
  Segmented,
  Space,
  Tag,
  Typography,
} from 'antd';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AdminTable, type AdminColumn } from '@/components/AdminTable';
import { QueryState } from '@/components/QueryState';
import { usePermission } from '@/hooks/usePermission';
import { useAllVideos, useHelpdesk, useHelpVideos, type HelpVideo } from './api';
import { useTourStore } from './tourStore';
import { VideoFormDrawer } from './VideoForm';
import { VideoPlayer } from './VideoPlayer';

/** W-HLP-01: help videos in my language, call the helpdesk, show the tour again; content admins manage the catalogue. */
export default function HelpPage() {
  const { t } = useTranslation();
  const canManage = usePermission('announce.send');
  const [tab, setTab] = useState<'videos' | 'manage'>('videos');
  const [search, setSearch] = useState('');
  const [playing, setPlaying] = useState<HelpVideo | null>(null);
  const [editing, setEditing] = useState<HelpVideo | null | 'new'>(null);
  const videos = useHelpVideos();
  const all = useAllVideos(canManage && tab === 'manage');
  const helpdesk = useHelpdesk();
  const startTour = useTourStore((s) => s.start);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (videos.data ?? []).filter(
      (v) => !q || v.title.toLowerCase().includes(q) || v.screenKey.toLowerCase().includes(q),
    );
  }, [videos.data, search]);

  const columns: AdminColumn<HelpVideo>[] = [
    { key: 'title', title: t('help.admin.title'), card: 'title', render: (v) => v.title },
    {
      key: 'active',
      title: t('help.admin.status'),
      card: 'badge',
      render: (v) => (
        <Tag color={v.isActive ? 'success' : 'default'}>
          {v.isActive ? t('help.admin.active') : t('help.admin.inactive')}
        </Tag>
      ),
    },
    { key: 'key', title: t('help.admin.screen_key'), render: (v) => v.screenKey },
    { key: 'lang', title: t('help.admin.language'), render: (v) => v.language },
    {
      key: 'src',
      title: t('help.admin.source'),
      priority: 2,
      render: (v) =>
        [v.url ? t('help.admin.src_link') : null, v.hasFile ? t('help.admin.src_file') : null]
          .filter(Boolean)
          .join(' + ') || t('help.admin.src_none'),
    },
    {
      key: 'act',
      title: '',
      card: 'actions',
      render: (v) => (
        <Button size="small" onClick={() => setEditing(v)}>
          {t('help.admin.edit')}
        </Button>
      ),
    },
  ];

  return (
    <PageContainer
      title={t('help.title')}
      extra={[
        <Button key="tour" icon={<RedoOutlined />} onClick={startTour}>
          {t('help.show_tour')}
        </Button>,
        helpdesk.data ? (
          <Button key="call" type="primary" icon={<PhoneOutlined />} href={`tel:${helpdesk.data}`}>
            {t('help.call_helpdesk')}
          </Button>
        ) : null,
      ]}
    >
      {canManage && (
        <Segmented
          style={{ marginBottom: 16 }}
          value={tab}
          onChange={(v) => setTab(v as 'videos' | 'manage')}
          options={[
            { value: 'videos', label: t('help.tab.videos') },
            { value: 'manage', label: t('help.tab.manage') },
          ]}
          aria-label={t('help.title')}
        />
      )}
      {tab === 'videos' ? (
        <>
          <Input.Search
            allowClear
            style={{ maxWidth: 420, marginBottom: 16 }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('help.search')}
            aria-label={t('help.search')}
          />
          <QueryState
            query={{ ...videos, data: videos.data ? filtered : undefined }}
            isEmpty={(d) => d.length === 0}
            empty={{
              filtered: !!search.trim(),
              onClearFilters: () => setSearch(''),
              title: search.trim() ? undefined : t('help.empty'),
            }}
            skeleton={{ variant: 'dashboard' }}
          >
            {(rows) => (
              <Row gutter={[16, 16]}>
                {rows.map((v) => (
                  <Col key={v.id} xs={24} md={12} lg={8}>
                    <Card size="small" data-testid="help-video">
                      <Flex vertical gap={8}>
                        <Typography.Text strong style={{ overflowWrap: 'anywhere' }}>
                          {v.title}
                        </Typography.Text>
                        <Space>
                          <Tag>{v.screenKey}</Tag>
                          <Tag>{v.language}</Tag>
                        </Space>
                        <Button icon={<PlayCircleOutlined />} onClick={() => setPlaying(v)}>
                          {t('help.watch')}
                        </Button>
                      </Flex>
                    </Card>
                  </Col>
                ))}
              </Row>
            )}
          </QueryState>
        </>
      ) : (
        <>
          <Flex justify="flex-end" style={{ marginBottom: 12 }}>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setEditing('new')}>
              {t('help.admin.add')}
            </Button>
          </Flex>
          <AdminTable<HelpVideo>
            ariaLabel={t('help.tab.manage')}
            query={{ ...all, data: all.data ? { data: all.data } : undefined }}
            columns={columns}
            rowKey={(v) => v.id}
            empty={{ title: t('help.empty') }}
          />
        </>
      )}
      <Modal
        open={!!playing}
        onCancel={() => setPlaying(null)}
        footer={null}
        title={playing?.title}
        destroyOnHidden
        width={640}
      >
        {playing && <VideoPlayer video={playing} />}
      </Modal>
      {canManage && (
        <VideoFormDrawer
          key={editing === 'new' ? 'new' : (editing?.id ?? 'none')}
          open={!!editing}
          video={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
    </PageContainer>
  );
}
