import { DownloadOutlined, LeftOutlined } from '@ant-design/icons';
import { Button, Card, Col, Progress, Row, Statistic, Steps, Typography } from 'antd';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { formatIndianNumber } from '@atol/shared';
import { handleApiError } from '@/api/errorHandler';
import { useBp } from '@/hooks/useBp';
import { downloadFile, type ImportBatch } from './api';

export const STEP_KEYS = ['template', 'upload', 'review', 'done'] as const;

/** Stepper: horizontal on md+, "Step n of 4" with a progress bar on phones (design 08 s1.3). */
export function WizardSteps({ current }: { current: number }) {
  const { t } = useTranslation();
  const bp = useBp();
  if (bp === 'xs' || bp === 'sm') {
    return (
      <div style={{ marginBottom: 16 }} role="group" aria-label={t('imports.steps.aria')}>
        <Typography.Text strong>
          {t('imports.steps.of', { n: current + 1, total: STEP_KEYS.length })}
          {' - '}
          {t(`imports.steps.${STEP_KEYS[current]}`)}
        </Typography.Text>
        <Progress
          percent={Math.round(((current + 1) / STEP_KEYS.length) * 100)}
          showInfo={false}
          size="small"
        />
      </div>
    );
  }
  return (
    <Steps
      current={current}
      size="small"
      style={{ marginBottom: 24 }}
      items={STEP_KEYS.map((k) => ({ title: t(`imports.steps.${k}`) }))}
    />
  );
}

export const typeLabel = (t: (k: string) => string, type: string) => t(`imports.type.${type}`);

export function Back() {
  const { t } = useTranslation();
  return (
    <Link to="/admin/imports">
      <Button type="link" icon={<LeftOutlined />} style={{ paddingInline: 0 }}>
        {t('imports.back_to_centre')}
      </Button>
    </Link>
  );
}

/** Download button with its own pending state; failures surface as a translated toast. */
export function DownloadButton({
  url,
  fallbackName,
  children,
  type,
  size,
}: {
  url: string;
  fallbackName: string;
  children: React.ReactNode;
  type?: 'primary' | 'default' | 'link';
  size?: 'small' | 'middle';
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      icon={<DownloadOutlined />}
      type={type}
      size={size}
      loading={busy}
      onClick={() => {
        if (busy) return;
        setBusy(true);
        downloadFile(url, fallbackName)
          .catch((e) => handleApiError(e))
          .finally(() => setBusy(false));
      }}
    >
      {children}
    </Button>
  );
}

// ------------------------------------------------------------------ steps 1 and 2: template, upload

// ------------------------------------------------------------------ steps 1 and 2: template, upload

export function Counts({ b }: { b: ImportBatch }) {
  const { t } = useTranslation();
  const tiles = [
    { k: 'total', v: b.totalRows },
    { k: 'valid', v: b.validRows },
    { k: 'duplicates', v: b.duplicateRows },
    { k: 'errors', v: b.errorRows },
  ];
  return (
    <Row gutter={[16, 16]} data-testid="import-counts">
      {tiles.map((x) => (
        <Col key={x.k} xs={24} sm={12} md={6}>
          <Card size="small">
            <Statistic
              title={t(`imports.counts.${x.k}`)}
              value={x.v}
              formatter={(v) => formatIndianNumber(Number(v))}
            />
          </Card>
        </Col>
      ))}
    </Row>
  );
}
