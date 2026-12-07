import { DownloadOutlined } from '@ant-design/icons';
import { Alert, Button, Dropdown, Flex, Progress } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/errorHandler';
import type { AppError } from '@/api/problem';
import { useOnline } from '@/hooks/useOnline';
import { downloadRegister, type RegisterName } from './api';

type State =
  | { s: 'idle' }
  | { s: 'running'; pct: number | null }
  | { s: 'done'; rows: number | null; file: string }
  | { s: 'error'; err: AppError; format: 'xlsx' | 'csv' };

/**
 * Export of the filtered register (reports.export). Shows progress while the file is built, a done line with the row
 * count, and the server's reason on failure (too many rows -> narrow the filters; too many exports -> wait) with Retry.
 */
export function ExportButton({
  name,
  filters,
  disabled,
  run: download,
  formats = ['xlsx', 'csv'],
}: {
  name?: RegisterName;
  filters?: Record<string, string>;
  disabled?: boolean;
  /** Another report's download (the SLA report); defaults to the register export. */
  run?: (
    format: 'xlsx' | 'csv',
    onProgress: (pct: number | null) => void,
  ) => Promise<{ rows: number | null; file: string }>;
  formats?: ('xlsx' | 'csv')[];
}) {
  const { t } = useTranslation();
  const online = useOnline();
  const [st, setSt] = useState<State>({ s: 'idle' });
  const run = async (format: 'xlsx' | 'csv') => {
    setSt({ s: 'running', pct: null });
    try {
      const onProgress = (pct: number | null) => setSt({ s: 'running', pct });
      const r = download
        ? await download(format, onProgress)
        : await downloadRegister(name as RegisterName, filters ?? {}, format, onProgress);
      setSt({ s: 'done', ...r });
    } catch (e) {
      setSt({ s: 'error', err: e as AppError, format });
    }
  };
  const running = st.s === 'running';
  return (
    <Flex vertical gap={8} style={{ minWidth: 0 }}>
      <Dropdown
        disabled={disabled || running || !online}
        trigger={['click']}
        menu={{
          items: formats.map((f) => ({ key: f, label: t(`registers.export.${f}`) })),
          onClick: ({ key }) => void run(key as 'xlsx' | 'csv'),
        }}
      >
        <Button
          icon={<DownloadOutlined />}
          loading={running}
          disabled={disabled || !online}
          data-testid="export-btn"
        >
          {online ? t('registers.export.button') : t('registers.export.offline')}
        </Button>
      </Dropdown>
      {st.s === 'running' && (
        <div role="status" data-testid="export-progress">
          <Progress
            percent={st.pct ?? 100}
            status="active"
            showInfo={st.pct !== null}
            size="small"
          />
          {t('registers.export.preparing')}
        </div>
      )}
      {st.s === 'done' && (
        <Alert
          type="success"
          showIcon
          closable
          onClose={() => setSt({ s: 'idle' })}
          data-testid="export-done"
          message={t('registers.export.done', { file: st.file, count: st.rows ?? 0 })}
        />
      )}
      {st.s === 'error' && (
        <Alert
          type="error"
          showIcon
          closable
          onClose={() => setSt({ s: 'idle' })}
          data-testid="export-error"
          data-code={st.err.code}
          message={errorMessage(st.err)}
          action={
            <Button size="small" onClick={() => void run(st.format)}>
              {t('state.error.retry')}
            </Button>
          }
        />
      )}
    </Flex>
  );
}
