import { fetchPage } from '@/features/masters/api';
import type { Location } from '@/features/masters/api';
import type { ClientLite, EnquiryType, VehicleTypeLite } from './api';
import { emptyLine, type EnquiryFormValues, type LineValues } from './schemas';

/** One line of the AI extraction (shape of `EnquiryPrefill.lines` from POST /email/threads/:id/extract). */
export interface PrefillLineIn {
  originText?: string | null;
  destinationText?: string | null;
  routeId?: string | null;
  vehicleTypeId?: string | null;
  vehicleTypeText?: string | null;
  qty?: number | null;
  loadingAt?: string | null;
  material?: string | null;
  weightT?: number | null;
}

export interface PrefillIn {
  type?: EnquiryType | null;
  priority?: 'NORMAL' | 'URGENT' | 'CRITICAL' | null;
  customerName?: string | null;
  lines?: PrefillLineIn[];
  contract?: { months?: number | null; monthlyQty?: number | null; startOn?: string | null } | null;
  notes?: string | null;
}

export interface EmailPrefillState {
  prefill: PrefillIn;
  emailThreadId: string;
  /** Client already linked to the thread, when known. */
  client?: { id: string; name: string } | null;
}

/** Reads `location.state` defensively: anything that is not the expected shape means "no prefill". */
export function readPrefillState(state: unknown): EmailPrefillState | null {
  if (!state || typeof state !== 'object') return null;
  const s = state as Record<string, unknown>;
  if (typeof s['emailThreadId'] !== 'string' || !s['emailThreadId']) return null;
  if (!s['prefill'] || typeof s['prefill'] !== 'object') return null;
  return {
    prefill: s['prefill'] as PrefillIn,
    emailThreadId: s['emailThreadId'],
    client: readRef(s['client']),
  };
}

function readRef(v: unknown): { id: string; name: string } | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Record<string, unknown>;
  return typeof r['id'] === 'string' && typeof r['name'] === 'string'
    ? { id: r['id'], name: r['name'] }
    : null;
}

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** Vehicle type id for the text: exact name first, then a single name that contains it (or it contains). */
export function matchVehicleType(
  text: string | null | undefined,
  types: VehicleTypeLite[],
): string | undefined {
  const n = norm(text ?? '');
  if (!n) return undefined;
  const exact = types.find((v) => norm(v.name) === n);
  if (exact) return exact.id;
  const near = types.filter((v) => norm(v.name).includes(n) || n.includes(norm(v.name)));
  return near.length === 1 ? near[0]?.id : undefined;
}

async function matchLocation(text: string | null | undefined): Promise<string | undefined> {
  const q = (text ?? '').replace(/\(.*\)/, '').trim();
  if (!q) return undefined;
  const hits = (await fetchPage<Location>('/lookups/locations', { q, isActive: true, pageSize: 5 }))
    .data;
  const exact = hits.filter((h) => norm(h.name) === norm(q));
  if (exact.length === 1) return exact[0]?.id;
  return hits.length === 1 ? hits[0]?.id : undefined;
}

async function matchClient(
  name: string | null | undefined,
): Promise<{ id: string; name: string } | undefined> {
  const q = (name ?? '').trim();
  if (!q) return undefined;
  const hits = (await fetchPage<ClientLite>('/clients', { q, isActive: true, pageSize: 5 })).data;
  const exact = hits.filter((h) => norm(h.name) === norm(q));
  const one = exact.length === 1 ? exact[0] : hits.length === 1 ? hits[0] : undefined;
  return one ? { id: one.id, name: one.name } : undefined;
}

export interface ResolvedPrefill {
  values: Partial<EnquiryFormValues>;
  client?: { id: string; name: string };
  /** Field groups that could not be matched; shown to the user as "please fill". */
  unmatched: ('client' | 'route' | 'vehicle_type' | 'qty')[];
}

/** Turns the extraction into editable form values; only unambiguous master matches are applied. */
export async function resolvePrefill(
  st: EmailPrefillState,
  vehicleTypes: VehicleTypeLite[],
): Promise<ResolvedPrefill> {
  const p = st.prefill;
  const unmatched = new Set<ResolvedPrefill['unmatched'][number]>();
  const lines: LineValues[] = [];
  for (const l of p.lines ?? []) {
    const [originId, destinationId] = await Promise.all([
      matchLocation(l.originText).catch(() => undefined),
      matchLocation(l.destinationText).catch(() => undefined),
    ]);
    if (!originId || !destinationId) unmatched.add('route');
    const vehicleTypeId =
      (l.vehicleTypeId && vehicleTypes.some((v) => v.id === l.vehicleTypeId)
        ? l.vehicleTypeId
        : undefined) ?? matchVehicleType(l.vehicleTypeText, vehicleTypes);
    if (!vehicleTypeId) unmatched.add('vehicle_type');
    if (!l.qty) unmatched.add('qty');
    lines.push({
      ...emptyLine(),
      route: { originId, destinationId, routeId: '' },
      vehicleTypeId,
      qty: l.qty ?? 1,
      loadingAt: l.loadingAt ?? undefined,
      material: l.material ?? '',
      weightT: l.weightT ?? null,
    });
  }
  let client: ResolvedPrefill['client'];
  if (!st.client) {
    client = await matchClient(p.customerName).catch(() => undefined);
    if (!client) unmatched.add('client');
  }
  const values: Partial<EnquiryFormValues> = {};
  if (p.priority) values.priority = p.priority;
  if (p.type) values.type = p.type;
  if (lines.length) values.lines = p.type === 'SINGLE' ? lines.slice(0, 1) : lines;
  if (p.type === 'CONTRACT' && p.contract) {
    values.contract = {
      months: p.contract.months ?? null,
      monthlyQty: p.contract.monthlyQty ?? null,
      startOn: p.contract.startOn ?? undefined,
    };
  }
  const clientId = st.client?.id ?? client?.id;
  if (clientId) values.clientId = clientId;
  if (p.notes) values.remarks = p.notes.slice(0, 2000);
  return { values, client: st.client ?? client, unmatched: [...unmatched] };
}
