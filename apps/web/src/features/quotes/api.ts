import { useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';

export type RequirementKind = 'enquiry' | 'placement';

export type VarianceBand = 'GREEN' | 'AMBER' | 'RED' | 'NONE';

export interface Variance {
  last: number | null;
  m1: number | null;
  m3: number | null;
  m6: number | null;
  m12: number | null;
  band: VarianceBand;
  basis: 'last' | 'm3' | 'm1' | 'm6' | 'm12' | null;
}

export interface PeriodStats {
  n: number;
  avgPaise: number;
  minPaise: number;
  maxPaise: number;
  medianPaise: number;
  lowSample: boolean;
}

export interface Benchmark {
  empty: boolean;
  last: { ratePaise: number; placedAt: string; old: boolean } | null;
  mtd: PeriodStats | null;
  previousMonth: PeriodStats | null;
  mtdVsPreviousMonthPct: number | null;
  m1: PeriodStats | null;
  m3: PeriodStats | null;
  m6: PeriodStats | null;
  m12: PeriodStats | null;
  sameMonthLastYear: PeriodStats | null;
  sampleSize: number;
  lowSample: boolean;
}

export interface LastPlaced {
  ratePaise: number;
  placedAt: string;
  deltaPaise?: number;
  variancePct?: number;
  /** The server will ask for a reason (check on and above the threshold). */
  needsReason?: boolean;
}

export interface QuoteVendor {
  id: string;
  firm: string;
  type: string;
  code?: string | null;
  appStatus?: string;
}

export const QUOTE_STATUSES = [
  'SUBMITTED',
  'WITHDRAWN',
  'DECLINED',
  'SELECTED',
  'NOT_SELECTED',
  'EXPIRED',
] as const;
export type QuoteStatus = (typeof QUOTE_STATUSES)[number];

export type ContactStatus =
  'SENT' | 'DELIVERED' | 'SEEN' | 'CALLED' | 'QUOTED' | 'DECLINED' | 'NOT_REACHABLE';

export interface QuoteRow {
  id: string;
  enquiryLineId: string | null;
  lineNo: number | null;
  vendor: QuoteVendor;
  approved: boolean;
  contactStatus: ContactStatus | null;
  status: QuoteStatus;
  source: string;
  isAssisted: boolean;
  enteredBy: { id: string; name: string | null } | null;
  onBehalfOf: { vendorId: string; firm: string } | null;
  qtyAvailable: number;
  availability: 'NOW' | 'FROM_DATE' | 'NOT_AVAILABLE';
  availableAt: string | null;
  validTill: string | null;
  remarks: string | null;
  isLate: boolean;
  revisionNo: number;
  revised: boolean;
  anomalyFlag: boolean | string | null;
  locked: boolean;
  receivedAt: string;
  /** Confidential block: all absent unless `canSeeRates`. */
  ratePaise?: number;
  rate2Paise?: number | null;
  totalPaise?: number;
  benchmarkAtWrite?: Benchmark | null;
  variance?: Variance | null;
  /** Last placed rate for the same route, vehicle type and load type, and this quote against it. */
  lastPlaced?: LastPlaced | null;
  /** Margin group only. */
  marginPaise?: number;
}

export interface GridLine {
  lineId: string | null;
  lineNo: number | null;
  qty: number;
  route: string;
  vehicleType: string;
  targetRatePaise: number | null;
  quoteCount: number;
  singleQuote: boolean;
  summary?: { lowestPaise: number | null; averagePaise: number | null; medianPaise: number | null };
  benchmark?: Benchmark | null;
  lastPlaced?: LastPlaced | null;
}

export interface NoQuoteRow {
  vendor: QuoteVendor;
  approved: boolean;
  contactStatus: ContactStatus | null;
  deliveryStatus: string;
}

export interface QuoteGrid {
  requirement: {
    kind: RequirementKind;
    id: string;
    number: string;
    status: string;
    quoteDeadlineAt: string | null;
    qtyRequired: number;
  };
  canSeeRates: boolean;
  lines: GridLine[];
  rows: QuoteRow[];
  noQuote: NoQuoteRow[];
}

export interface RevisionChange {
  field: string;
  from: unknown;
  to: unknown;
}

export interface QuoteRevision {
  revisionNo: number;
  at: string;
  source: string;
  reason: string | null;
  changedBy: { id: string; type: string; name: string | null } | null;
  values: {
    ratePaise?: number;
    rate2Paise?: number | null;
    qtyAvailable: number;
    availability: string;
    availableAt: string | null;
    remarks: string | null;
  };
  changes: RevisionChange[];
}

export const quoteKeys = {
  all: ['quotes'] as const,
  grid: (kind: RequirementKind, id: string, opts: GridOptions) =>
    ['quotes', 'grid', kind, id, opts] as const,
  gridOf: (kind: RequirementKind, id: string) => ['quotes', 'grid', kind, id] as const,
  revisions: (id: string) => ['quotes', 'revisions', id] as const,
};

export interface GridOptions {
  includeInactive?: boolean;
  lateOnly?: boolean;
}

const basePath = (kind: RequirementKind, id: string) =>
  `/${kind === 'enquiry' ? 'enquiries' : 'placements'}/${id}/quotes`;

export const gridUrl = basePath;

export const useQuoteGrid = (
  kind: RequirementKind,
  id: string,
  opts: GridOptions,
  refetchInterval: number | false = false,
) =>
  useQuery({
    queryKey: quoteKeys.grid(kind, id, opts),
    enabled: !!id,
    refetchInterval,
    queryFn: async () => (await api.get<QuoteGrid>(basePath(kind, id), { params: opts })).data,
  });

export const useQuoteRevisions = (id: string | null) =>
  useQuery({
    queryKey: quoteKeys.revisions(id ?? ''),
    enabled: !!id,
    queryFn: async () =>
      (
        await api.get<{ quoteId: string; current: number; data: QuoteRevision[] }>(
          `/quotes/${id}/revisions`,
        )
      ).data,
  });

/** Quote sources in the grid that staff or the vendor entered. */
export const QUOTE_SOURCES = ['APP', 'FLOW', 'LINK', 'PHONE', 'WA_REPLY', 'EXCEL'] as const;
