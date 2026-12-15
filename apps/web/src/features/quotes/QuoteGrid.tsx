import {
  CheckOutlined,
  EditOutlined,
  FileExcelOutlined,
  PhoneOutlined,
  UploadOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Empty,
  Flex,
  Segmented,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
  theme,
  type TableColumnsType,
} from 'antd';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { QueryState } from '@/components/QueryState';
import { RateCell } from '@/components/RateCell';
import { DownloadButton } from '@/features/imports/ImportWizard';
import { POLL_MS } from '@/features/enquiries/api';
import { useLiveEvents, useLiveRoom } from '@/features/enquiries/live';
import { useBp } from '@/hooks/useBp';
import { useOptionLabel } from '@/hooks/useOptions';
import { usePermission } from '@/hooks/usePermission';
import { formatDate, formatDateTime } from '@/lib/dates';
import {
  gridUrl,
  quoteKeys,
  useQuoteGrid,
  type GridLine,
  type QuoteGrid,
  type QuoteRow,
  type RequirementKind,
} from './api';
import { AssistedQuoteDrawer } from './AssistedQuoteDrawer';
import { RevisionsDrawer } from './RevisionsDrawer';
import { SelectQuoteDialog } from './SelectQuoteDialog';
import {
  BenchTile,
  ContactChip,
  LateTag,
  QuoteStatusChip,
  RevisedTag,
  SampleNote,
  VarianceLegend,
  VarianceTag,
  lastPlacedSub,
} from './ui';

export const QUOTE_EVENTS = [
  'quote.created',
  'quote.revised',
  'quote.withdrawn',
  'quote.declined',
  'quote.selected',
] as const;

const HIGHLIGHT_MS = 5000;

/** Rows whose revision or status changed since the previous load are marked for a few seconds. */
export function useFreshRows(rows: QuoteRow[] | undefined): Set<string> {
  const seen = useRef<Map<string, string> | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  useEffect(() => {
    if (!rows) return;
    const cur = new Map(rows.map((r) => [r.id, `${r.revisionNo}:${r.status}`]));
    const prev = seen.current;
    seen.current = cur;
    if (!prev) return;
    const changed = [...cur].filter(([id, sig]) => prev.get(id) !== sig).map(([id]) => id);
    if (!changed.length) return;
    setFresh(new Set(changed));
    const timer = setTimeout(() => setFresh(new Set()), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [rows]);
  return fresh;
}

interface Props {
  kind: RequirementKind;
  id: string;
}

/** W-QUO-01: the quote comparison grid as a tab of the enquiry or placement. Rates arrive only when the API sends them. */
export function QuoteGridTab({ kind, id }: Props) {
  const qc = useQueryClient();
  const [includeInactive, setIncludeInactive] = useState(false);
  const [lateOnly, setLateOnly] = useState(false);
  const opts = useMemo(() => ({ includeInactive, lateOnly }), [includeInactive, lateOnly]);

  const refresh = () => void qc.invalidateQueries({ queryKey: quoteKeys.gridOf(kind, id) });
  const onQuoteEvent = (p?: { requirementId?: string }) => {
    if (!p?.requirementId || p.requirementId === id) refresh();
  };
  useLiveRoom(`requirement:${kind}:${id}`);
  const { connected } = useLiveEvents(
    Object.fromEntries(QUOTE_EVENTS.map((e) => [e, onQuoteEvent])),
    refresh,
  );
  const query = useQuoteGrid(kind, id, opts, connected ? false : POLL_MS);

  return (
    <QueryState query={query} skeleton={{ variant: 'list' }} isEmpty={() => false}>
      {(grid) => (
        <GridBody
          kind={kind}
          id={id}
          grid={grid}
          includeInactive={includeInactive}
          lateOnly={lateOnly}
          setIncludeInactive={setIncludeInactive}
          setLateOnly={setLateOnly}
          connected={connected}
        />
      )}
    </QueryState>
  );
}

function LineSummary({ line, multi }: { line: GridLine; multi: boolean }) {
  const { t } = useTranslation();
  const b = line.benchmark;
  return (
    <Card
      size="small"
      data-testid="line-summary"
      title={
        <Space wrap size={4}>
          {multi && <Tag>{`#${line.lineNo}`}</Tag>}
          <span style={{ whiteSpace: 'normal' }}>
            {line.route} - {line.vehicleType} x {line.qty}
          </span>
          {line.singleQuote && <Tag>{t('quotes.summary.single')}</Tag>}
        </Space>
      }
    >
      {line.summary ? (
        <div className="bench-tiles">
          <BenchTile
            testId="tile-lowest"
            label={t('quotes.summary.lowest')}
            paise={line.summary.lowestPaise}
            sub={t('quotes.summary.count', { n: line.quoteCount })}
          />
          <BenchTile label={t('quotes.summary.average')} paise={line.summary.averagePaise} />
          <BenchTile label={t('quotes.summary.median')} paise={line.summary.medianPaise} />
          <BenchTile
            testId="tile-last"
            label={t('quotes.bench.last')}
            paise={b?.last?.ratePaise}
            sub={lastPlacedSub(b, t)}
          />
          <BenchTile
            label={t('quotes.bench.avg3')}
            paise={b?.m3?.avgPaise}
            sub={b ? <SampleNote n={b.m3?.n ?? 0} low={b.m3?.lowSample ?? true} /> : undefined}
          />
          {line.targetRatePaise !== null && line.targetRatePaise !== undefined && (
            <BenchTile label={t('quotes.summary.target')} paise={line.targetRatePaise} />
          )}
        </div>
      ) : (
        <Typography.Text type="secondary">
          {t('quotes.summary.count', { n: line.quoteCount })}
        </Typography.Text>
      )}
    </Card>
  );
}

interface BodyProps {
  kind: RequirementKind;
  id: string;
  grid: QuoteGrid;
  includeInactive: boolean;
  lateOnly: boolean;
  setIncludeInactive: (v: boolean) => void;
  setLateOnly: (v: boolean) => void;
  connected: boolean;
}

function GridBody({
  kind,
  id,
  grid,
  includeInactive,
  lateOnly,
  setIncludeInactive,
  setLateOnly,
  connected,
}: BodyProps) {
  const { t } = useTranslation();
  const availabilityLabel = useOptionLabel('AVAILABILITY');
  const bp = useBp();
  const { token } = theme.useToken();
  const canAssist = usePermission('quotes.assist');
  const canSelect = usePermission('quotes.select');
  const canExport = usePermission('export.run');
  const [view, setView] = useState<'table' | 'cards' | null>(null);
  const [selecting, setSelecting] = useState<QuoteRow | null>(null);
  const [assisted, setAssisted] = useState<{ vendorId?: string } | null>(null);
  const [revisions, setRevisions] = useState<QuoteRow | null>(null);
  const fresh = useFreshRows(grid.rows);

  const { canSeeRates, rows, lines } = grid;
  const multi = lines.length > 1;
  const showMargin = rows.some((r) => r.marginPaise !== undefined);
  const effective = view ?? (bp === 'xs' ? 'cards' : 'table');
  const wide = bp === 'lg' || bp === 'xl';

  const actions = (r: QuoteRow) => (
    <Space wrap size={4}>
      {canSelect && r.status === 'SUBMITTED' && !r.locked && (
        <Button
          size="small"
          type="primary"
          icon={<CheckOutlined />}
          onClick={() => setSelecting(r)}
        >
          {t('quotes.action.select')}
        </Button>
      )}
      {canAssist && r.status === 'SUBMITTED' && !r.locked && (
        <Button
          size="small"
          icon={<EditOutlined />}
          aria-label={t('quotes.action.revise_for', { vendor: r.vendor.firm })}
          onClick={() => setAssisted({ vendorId: r.vendor.id })}
        >
          {t('quotes.action.revise')}
        </Button>
      )}
    </Space>
  );

  const vendorCell = (r: QuoteRow) => (
    <Space direction="vertical" size={2}>
      <Typography.Text strong style={{ overflowWrap: 'anywhere' }}>
        {r.vendor.firm}
      </Typography.Text>
      <Space size={4} wrap>
        {r.approved && (
          <Tag icon={<CheckOutlined />} style={{ marginInlineEnd: 0 }}>
            {t('quotes.approved')}
          </Tag>
        )}
        {multi && r.lineNo !== null && <Tag style={{ marginInlineEnd: 0 }}>{`#${r.lineNo}`}</Tag>}
        {r.anomalyFlag ? (
          <Tag icon={<WarningOutlined />} color="warning" style={{ marginInlineEnd: 0 }}>
            {t('quotes.anomaly')}
          </Tag>
        ) : null}
      </Space>
    </Space>
  );

  const rateCell = (r: QuoteRow) => (
    <Space direction="vertical" size={0}>
      <RateCell paise={r.totalPaise} strong showPaise={(r.totalPaise ?? 0) % 100 !== 0} />
      {r.rate2Paise ? (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {t('quotes.two_part')}
        </Typography.Text>
      ) : null}
    </Space>
  );

  const availability = (r: QuoteRow) =>
    r.availability === 'FROM_DATE' && r.availableAt
      ? t('quotes.availability.from', { date: formatDate(r.availableAt) })
      : availabilityLabel(r.availability);

  const sourceCell = (r: QuoteRow) => (
    <Space direction="vertical" size={0}>
      <Typography.Text>
        {t(`quotes.source.${r.source}`, { defaultValue: r.source })}
      </Typography.Text>
      {r.isAssisted && r.enteredBy?.name && (
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          {t('quotes.entered_by', { name: r.enteredBy.name })}
        </Typography.Text>
      )}
    </Space>
  );

  const statusCell = (r: QuoteRow) => (
    <Space size={4} wrap>
      <QuoteStatusChip status={r.status} />
      {r.isLate && <LateTag />}
      {r.revised && <RevisedTag n={r.revisionNo} onClick={() => setRevisions(r)} />}
    </Space>
  );

  const columns: TableColumnsType<QuoteRow> = [
    {
      key: 'vendor',
      title: t('quotes.col.vendor'),
      width: 170,
      fixed: wide ? undefined : 'left',
      render: (_v, r) => vendorCell(r),
    },
    ...(canSeeRates
      ? ([
          {
            key: 'rate',
            title: t('quotes.col.rate'),
            width: 120,
            align: 'right',
            fixed: wide ? undefined : 'left',
            render: (_v, r) => rateCell(r),
          },
          {
            key: 'variance',
            title: t('quotes.col.variance'),
            width: 110,
            render: (_v, r) => <VarianceTag variance={r.variance} />,
          },
        ] as TableColumnsType<QuoteRow>)
      : []),
    { key: 'status', title: t('quotes.col.status'), width: 190, render: (_v, r) => statusCell(r) },
    { key: 'qty', title: t('quotes.col.qty'), width: 70, dataIndex: 'qtyAvailable' },
    {
      key: 'avail',
      responsive: ['md'],
      title: t('quotes.col.availability'),
      width: 140,
      render: (_v, r) => availability(r),
    },
    {
      key: 'source',
      responsive: ['xxl'],
      title: t('quotes.col.source'),
      width: 150,
      render: (_v, r) => sourceCell(r),
    },
    {
      key: 'contact',
      responsive: ['md'],
      title: t('quotes.col.contact'),
      width: 130,
      render: (_v, r) => <ContactChip status={r.contactStatus} />,
    },
    ...(canSeeRates
      ? ([
          {
            key: 'bench',
            responsive: ['xxl'],
            title: t('quotes.col.bench_at_write'),
            width: 200,
            render: (_v, r) => {
              const b = r.benchmarkAtWrite;
              if (!b || b.empty)
                return (
                  <Typography.Text type="secondary">{t('quotes.bench.no_history')}</Typography.Text>
                );
              return (
                <Space direction="vertical" size={0}>
                  <span>
                    {t('quotes.bench.last_short')} <RateCell paise={b.last?.ratePaise} />
                  </span>
                  <span>
                    {t('quotes.bench.avg3_short')} <RateCell paise={b.m3?.avgPaise} />
                  </span>
                  <SampleNote n={b.sampleSize} low={b.lowSample} />
                </Space>
              );
            },
          },
        ] as TableColumnsType<QuoteRow>)
      : []),
    ...(showMargin
      ? ([
          {
            key: 'margin',
            title: t('quotes.col.margin'),
            width: 110,
            align: 'right',
            render: (_v, r) => <RateCell paise={r.marginPaise} />,
          },
        ] as TableColumnsType<QuoteRow>)
      : []),
    {
      key: 'received',
      responsive: ['xxl'],
      title: t('quotes.col.received'),
      width: 150,
      render: (_v, r) => formatDateTime(r.receivedAt),
    },
    {
      key: 'actions',
      title: t('quotes.col.actions'),
      width: 190,
      render: (_v, r) => actions(r),
    },
  ];

  const rowStyle = (r: QuoteRow): React.CSSProperties | undefined =>
    fresh.has(r.id) ? { background: token.colorInfoBg, transition: 'background 1s' } : undefined;

  const cards = (
    <div className="quote-cards" data-testid="quote-cards">
      {rows.map((r) => (
        <Card key={r.id} size="small" style={rowStyle(r)} data-testid="quote-card">
          <Flex justify="space-between" align="start" gap={8} wrap>
            {vendorCell(r)}
            {canSeeRates && (
              <Space direction="vertical" size={2} align="end">
                {rateCell(r)}
                <VarianceTag variance={r.variance} />
              </Space>
            )}
          </Flex>
          <div style={{ marginTop: 8 }}>{statusCell(r)}</div>
          <Typography.Paragraph type="secondary" style={{ margin: '8px 0', fontSize: 13 }}>
            {[
              `${t('quotes.col.qty')}: ${r.qtyAvailable}`,
              availability(r),
              t(`quotes.source.${r.source}`, { defaultValue: r.source }),
            ].join(' · ')}
          </Typography.Paragraph>
          {r.marginPaise !== undefined && (
            <Typography.Paragraph style={{ margin: '0 0 8px' }}>
              {t('quotes.col.margin')}: <RateCell paise={r.marginPaise} />
            </Typography.Paragraph>
          )}
          {actions(r)}
        </Card>
      ))}
    </div>
  );

  const nobody = rows.length === 0;

  return (
    <Space direction="vertical" size={12} style={{ width: '100%' }}>
      {!canSeeRates && (
        <Alert type="info" showIcon message={t('quotes.rates_hidden')} data-testid="rates-hidden" />
      )}
      {!connected && <Alert type="warning" showIcon banner message={t('quotes.live_off')} />}
      {lines.map((l) => (
        <LineSummary key={l.lineId ?? 'one'} line={l} multi={multi} />
      ))}
      <Flex justify="space-between" align="center" gap={8} wrap>
        <Space wrap size={[12, 8]}>
          <Space size={6}>
            <Switch
              size="small"
              checked={includeInactive}
              onChange={setIncludeInactive}
              aria-label={t('quotes.filter.inactive')}
            />
            <span>{t('quotes.filter.inactive')}</span>
          </Space>
          <Space size={6}>
            <Switch
              size="small"
              checked={lateOnly}
              onChange={setLateOnly}
              aria-label={t('quotes.filter.late')}
            />
            <span>{t('quotes.filter.late')}</span>
          </Space>
          <Segmented
            size="small"
            value={effective}
            onChange={(v) => setView(v as 'table' | 'cards')}
            options={[
              { value: 'table', label: t('quotes.view.table') },
              { value: 'cards', label: t('quotes.view.cards') },
            ]}
          />
        </Space>
        <Space wrap>
          {canAssist && (
            <Button type="primary" icon={<PhoneOutlined />} onClick={() => setAssisted({})}>
              {t('quotes.action.enter_rate')}
            </Button>
          )}
          {canAssist && (
            <Link to="/quotes/import">
              <Button icon={<UploadOutlined />}>{t('quotes.action.upload')}</Button>
            </Link>
          )}
          {canExport && (
            <DownloadButton
              url={`${gridUrl(kind, id)}/export`}
              fallbackName={`atol-${kind}-quotes.xlsx`}
            >
              <FileExcelOutlined /> {t('quotes.action.export')}
            </DownloadButton>
          )}
        </Space>
      </Flex>
      {canSeeRates && rows.length > 0 && <VarianceLegend />}

      {nobody ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description={includeInactive || lateOnly ? t('quotes.empty_filtered') : t('quotes.empty')}
        >
          {canAssist && !includeInactive && !lateOnly && (
            <Button type="primary" onClick={() => setAssisted({})}>
              {t('quotes.action.enter_rate')}
            </Button>
          )}
        </Empty>
      ) : effective === 'cards' ? (
        cards
      ) : (
        <Table<QuoteRow>
          size="small"
          rowKey="id"
          columns={columns}
          dataSource={rows}
          pagination={false}
          scroll={{ x: 'max-content' }}
          onRow={(r) =>
            ({ style: rowStyle(r), 'data-fresh': fresh.has(r.id) ? 'true' : undefined }) as never
          }
        />
      )}

      {grid.noQuote.length > 0 && (
        <Card size="small" title={t('quotes.no_quote.title', { n: grid.noQuote.length })}>
          <Flex vertical gap={8} data-testid="no-quote">
            {grid.noQuote.map((n) => (
              <Flex key={n.vendor.id} justify="space-between" align="center" gap={8} wrap>
                <Space wrap size={6}>
                  <Typography.Text>{n.vendor.firm}</Typography.Text>
                  {n.approved && <Tag style={{ marginInlineEnd: 0 }}>{t('quotes.approved')}</Tag>}
                  <ContactChip status={n.contactStatus} />
                </Space>
                {canAssist && (
                  <Button
                    size="small"
                    icon={<PhoneOutlined />}
                    onClick={() => setAssisted({ vendorId: n.vendor.id })}
                  >
                    {t('quotes.action.enter_rate_for', { vendor: n.vendor.firm })}
                  </Button>
                )}
              </Flex>
            ))}
          </Flex>
        </Card>
      )}

      <SelectQuoteDialog
        open={!!selecting}
        row={selecting}
        kind={kind}
        canSeeRates={canSeeRates}
        onClose={() => setSelecting(null)}
      />
      <AssistedQuoteDrawer
        open={!!assisted}
        onClose={() => setAssisted(null)}
        kind={kind}
        requirementId={id}
        grid={grid}
        presetVendorId={assisted?.vendorId}
      />
      <RevisionsDrawer
        quoteId={revisions?.id ?? null}
        vendor={revisions?.vendor.firm}
        onClose={() => setRevisions(null)}
      />
    </Space>
  );
}
