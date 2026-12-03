import { PaperClipOutlined } from '@ant-design/icons';
import { Button, Flex, Typography, Upload } from 'antd';
import { useTranslation } from 'react-i18next';
import { checkFile, formatBytes } from '@/lib/upload';
import { notify } from '@/app/notify';
import { ATTACH_EXT, ATTACH_MAX_MB } from './api';

/** One optional attachment (PDF, JPG or PNG, 5 MB): validated here, uploaded after the announcement is created. */
export function AttachmentField({
  file,
  onChange,
}: {
  file: File | null;
  onChange: (f: File | null) => void;
}) {
  const { t } = useTranslation();
  return (
    <Flex vertical gap={4}>
      <Upload
        accept={ATTACH_EXT.join(',')}
        maxCount={1}
        showUploadList={false}
        beforeUpload={(f) => {
          const problem = checkFile(f, { exts: ATTACH_EXT, maxMb: ATTACH_MAX_MB });
          if (problem) {
            notify.error(
              t(`documents.upload.err_${problem}`, {
                types: 'PDF, JPG, PNG',
                max: ATTACH_MAX_MB,
              }),
            );
          } else onChange(f);
          return Upload.LIST_IGNORE;
        }}
      >
        <Button icon={<PaperClipOutlined />}>{t('announcements.compose.attach')}</Button>
      </Upload>
      {file ? (
        <Flex gap={8} align="center" wrap>
          <Typography.Text style={{ overflowWrap: 'anywhere' }}>
            {file.name} ({formatBytes(file.size)})
          </Typography.Text>
          <Button size="small" type="link" onClick={() => onChange(null)}>
            {t('announcements.compose.remove')}
          </Button>
        </Flex>
      ) : (
        <Typography.Text type="secondary">
          {t('announcements.compose.attach_hint', { max: ATTACH_MAX_MB })}
        </Typography.Text>
      )}
    </Flex>
  );
}
