import { neutral } from '@/theme';
import { PlayCircleOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, Spin } from 'antd';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toAppError } from '@/api/problem';
import { errorMessage } from '@/api/errorHandler';
import { useOnline } from '@/hooks/useOnline';
import { fetchObjectUrl } from '@/lib/blob';
import type { HelpVideo } from './api';

/**
 * One help video. A hosted link opens in a new tab; an uploaded file is fetched with the session token and played
 * in the page. Offline: say that the video needs internet (US-M23-02 AC3), the text help still works.
 */
export function VideoPlayer({ video }: { video: HelpVideo }) {
  const { t } = useTranslation();
  const online = useOnline();
  const [src, setSrc] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(
    () => () => {
      if (src) URL.revokeObjectURL(src);
    },
    [src],
  );

  if (!online) return <Alert type="warning" showIcon message={t('help.offline')} />;

  const play = async () => {
    setLoading(true);
    setError(null);
    try {
      setSrc(await fetchObjectUrl(`/help-videos/${video.id}/file`));
    } catch (e) {
      setError(errorMessage(toAppError(e)));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Flex vertical gap={8}>
      {src && (
        <video
          src={src}
          controls
          autoPlay
          style={{ width: '100%', maxHeight: 360, background: neutral.grey900 }}
        >
          <track kind="captions" />
        </video>
      )}
      {error && <Alert type="error" showIcon message={error} />}
      <Flex gap={8} wrap>
        {video.hasFile && !src && (
          <Button
            type="primary"
            icon={loading ? <Spin size="small" /> : <PlayCircleOutlined />}
            onClick={() => void play()}
            disabled={loading}
          >
            {t('help.play')}
          </Button>
        )}
        {video.url && (
          <Button
            type={video.hasFile ? 'default' : 'primary'}
            icon={<PlayCircleOutlined />}
            href={video.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t('help.watch_link')}
          </Button>
        )}
      </Flex>
    </Flex>
  );
}
