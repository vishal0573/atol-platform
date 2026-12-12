import { QuestionCircleOutlined } from '@ant-design/icons';
import { Button, Drawer, Empty, Flex, Skeleton, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { ErrorState } from '@/components/ErrorState';
import { useBp } from '@/hooks/useBp';
import { screenKeyFor, useHelpVideos } from './api';
import { VideoPlayer } from './VideoPlayer';

/** "?" on every screen: opens the help video that belongs to it (W-HLP-01), with a link to the full help centre. */
export function HelpButton() {
  const { t } = useTranslation();
  const bp = useBp();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const key = screenKeyFor(pathname);
  const q = useHelpVideos(key, open);
  const video = q.data?.[0];
  return (
    <>
      <Button
        type="text"
        icon={<QuestionCircleOutlined />}
        aria-label={t('help.button_aria')}
        onClick={() => setOpen(true)}
      />
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title={t('help.this_screen')}
        width={bp === 'xs' ? '100%' : 480}
        destroyOnHidden
      >
        {q.isPending ? (
          <Skeleton active />
        ) : q.isError ? (
          <ErrorState error={q.error} onRetry={() => void q.refetch()} retrying={q.isFetching} />
        ) : video ? (
          <Flex vertical gap={12}>
            <Typography.Title level={5} style={{ margin: 0 }}>
              {video.title}
            </Typography.Title>
            <VideoPlayer video={video} />
          </Flex>
        ) : (
          <Empty description={t('help.none_for_screen')} image={Empty.PRESENTED_IMAGE_SIMPLE} />
        )}
        <div style={{ marginTop: 16 }}>
          <Link to="/help" onClick={() => setOpen(false)}>
            {t('help.open_centre')}
          </Link>
        </div>
      </Drawer>
    </>
  );
}
