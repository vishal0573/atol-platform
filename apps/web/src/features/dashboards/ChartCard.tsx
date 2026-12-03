import { Card, Segmented, Typography } from 'antd';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Card around one chart: title, one-line summary (read by screen readers), and a chart <-> table toggle so every
 * value is reachable without the canvas (design 03 s7.2 "Show as table").
 */
export function ChartCard({
  title,
  summary,
  chart,
  table,
  extra,
  note,
  testId,
  defaultView = 'chart',
}: {
  title: ReactNode;
  summary: string;
  chart: ReactNode;
  table: ReactNode;
  extra?: ReactNode;
  note?: ReactNode;
  testId?: string;
  defaultView?: 'chart' | 'table';
}) {
  const { t } = useTranslation();
  const [view, setView] = useState<'chart' | 'table'>(defaultView);
  return (
    <Card
      size="small"
      title={title}
      data-testid={testId}
      extra={
        <>
          {extra}
          <Segmented
            size="small"
            value={view}
            onChange={(v) => setView(v as 'chart' | 'table')}
            aria-label={t('dashboards.view.label')}
            options={[
              { value: 'chart', label: t('dashboards.view.chart') },
              { value: 'table', label: t('dashboards.view.table') },
            ]}
          />
        </>
      }
    >
      <Typography.Paragraph
        type="secondary"
        style={{ marginBottom: 8 }}
        data-testid="chart-summary"
      >
        {summary}
      </Typography.Paragraph>
      {view === 'chart' ? (
        <div role="img" aria-label={summary}>
          {chart}
        </div>
      ) : (
        table
      )}
      {note && (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {note}
        </Typography.Text>
      )}
    </Card>
  );
}
