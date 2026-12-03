import type { MaskGroup } from '../../common/field-mask/field-groups';
import type { RegisterName } from './dto/registers.dto';

export type ColType = 'text' | 'int' | 'money' | 'datetime' | 'bool';

/** One export / table column. `group` = confidential group the viewer must hold, else the column is left out. */
export interface RegisterColumn {
  key: string;
  type: ColType;
  width: number;
  group?: MaskGroup;
  /** Dotted path into the presented row. */
  path: string;
}

const c = (
  key: string,
  type: ColType,
  width: number,
  path = key,
  group?: MaskGroup,
): RegisterColumn => ({ key, type, width, path, group });

const ENQUIRY_BASE: RegisterColumn[] = [
  c('number', 'text', 16),
  c('type', 'text', 12),
  c('status', 'text', 22),
  c('outcome', 'text', 12),
  c('client', 'text', 28, 'client.name'),
  c('branch', 'text', 18, 'branch.name'),
  c('owner', 'text', 22, 'owner.name'),
  c('routes', 'text', 36, 'routesText'),
  c('vehicle_types', 'text', 24, 'vehicleTypesText'),
  c('qty', 'int', 8),
  c('quotes', 'int', 8, 'quotesCount'),
  c('created_at', 'datetime', 18, 'createdAt'),
  c('first_quote_at', 'datetime', 18, 'firstQuoteAt'),
  c('rate_sent_at', 'datetime', 18, 'rateSentAt'),
  c('rate_sent_late', 'bool', 10, 'rateSentLate'),
  c('reason', 'text', 26, 'reason.label'),
  c('closed_at', 'datetime', 18, 'closedAt'),
  c('client_rate', 'money', 14, 'clientRatePaise', 'client_rate'),
];

const PLACEMENT_BASE: RegisterColumn[] = [
  c('number', 'text', 16),
  c('status', 'text', 18),
  c('client', 'text', 28, 'client.name'),
  c('branch', 'text', 18, 'branch.name'),
  c('owner', 'text', 22, 'owner.name'),
  c('route', 'text', 32, 'routeText'),
  c('vehicle_type', 'text', 20, 'vehicleType.name'),
  c('qty_required', 'int', 10, 'qtyRequired'),
  c('qty_confirmed', 'int', 10, 'qtyConfirmed'),
  c('loading_at', 'datetime', 18, 'loadingAt'),
  c('deadline_at', 'datetime', 18, 'deadlineAt'),
  c('overdue', 'bool', 9),
  c('created_at', 'datetime', 18, 'createdAt'),
  c('reason', 'text', 26, 'reason.label'),
  c('client_rate', 'money', 14, 'clientRatePaise', 'client_rate'),
  c('vendor_rate_avg', 'money', 14, 'avgVendorRate', 'vendor_rate'),
  c('margin', 'money', 14, 'marginPaise', 'margin'),
];

export const REGISTER_COLUMNS: Record<RegisterName, RegisterColumn[]> = {
  enquiries: ENQUIRY_BASE,
  placements: PLACEMENT_BASE,
  'failed-placements': PLACEMENT_BASE.filter((x) => !['vendor_rate_avg', 'margin'].includes(x.key)),
  'lost-business': [
    c('number', 'text', 16),
    c('client', 'text', 28, 'client.name'),
    c('branch', 'text', 18, 'branch.name'),
    c('marketing_person', 'text', 22, 'owner.name'),
    c('reason', 'text', 26, 'reason.label'),
    c('status', 'text', 22),
    c('routes', 'text', 36, 'routesText'),
    c('qty', 'int', 8),
    c('created_at', 'datetime', 18, 'createdAt'),
    c('closed_at', 'datetime', 18, 'closedAt'),
    c('client_rate', 'money', 14, 'clientRatePaise', 'client_rate'),
  ],
  quotes: [
    c('requirement', 'text', 18, 'requirement.number'),
    c('requirement_type', 'text', 12, 'requirement.type'),
    c('vendor', 'text', 28, 'vendor.firm'),
    c('vehicle_type', 'text', 20, 'vehicleType.name'),
    c('vendor_rate', 'money', 14, 'ratePaise', 'vendor_rate'),
    c('status', 'text', 14),
    c('source', 'text', 10),
    c('late', 'bool', 8, 'isLate'),
    c('revision', 'int', 9, 'revisionNo'),
    c('received_at', 'datetime', 18, 'receivedAt'),
  ],
};

export const SORTABLE: Record<RegisterName, string[]> = {
  enquiries: ['createdAt', 'number', 'status', 'quoteDeadlineAt', 'postedAt', 'closedAt'],
  placements: ['createdAt', 'number', 'status', 'loadingAt', 'deadlineAt'],
  'failed-placements': ['createdAt', 'number', 'status', 'loadingAt'],
  'lost-business': ['createdAt', 'number', 'closedAt'],
  quotes: ['receivedAt', 'ratePaise', 'status'],
};
