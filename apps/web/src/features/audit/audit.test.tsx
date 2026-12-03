import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '@/test/utils';
import type { AuditEntry } from './api';
import { DiffView } from './DiffView';
import { buildAuditRows } from './exportXlsx';
import { filterSchema } from './AuditPage';

const entry: AuditEntry = {
  id: 'a1',
  at: '2026-12-03T09:51:22.006Z',
  actorId: 'u1',
  actorRole: 'ADMIN',
  action: 'UPDATE',
  entity: 'Enquiry',
  entityId: 'e1',
  branchId: null,
  before: { status: 'DRAFT' },
  after: { status: 'POSTED' },
  reason: null,
  ip: null,
  device: null,
  requestId: null,
  diff: [
    { field: 'status', before: 'DRAFT', after: 'POSTED' },
    { field: 'marginPaise', masked: true },
  ],
};

describe('audit diff', () => {
  it('shows old and new values, and a lock badge instead of a confidential value', () => {
    renderWithProviders(<DiffView entry={entry} />);
    expect(screen.getByText('DRAFT')).toBeInTheDocument();
    expect(screen.getByText('POSTED')).toBeInTheDocument();
    expect(screen.getAllByTestId('lock-badge')).toHaveLength(2); // old and new cell
    expect(screen.getAllByText('Restricted').length).toBeGreaterThan(0);
  });

  it('exports masked fields as "restricted", never a value', () => {
    const rows = buildAuditRows([entry], {
      headers: [],
      restricted: 'Restricted',
      yes: 'Yes',
      no: 'No',
      sheet: 'Audit',
    });
    expect(rows).toHaveLength(2);
    expect(rows[0]!.slice(-3)).toEqual(['status', 'DRAFT', 'POSTED']);
    expect(rows[1]!.slice(-3)).toEqual(['marginPaise', 'Restricted', 'Restricted']);
  });

  it('limits the filter range to 12 months and checks IDs', () => {
    const ok = { entity: '', entityId: '', actorId: '', action: '', branchId: '' };
    expect(filterSchema.safeParse({ ...ok, range: ['2026-01-01', '2026-06-01'] }).success).toBe(
      true,
    );
    expect(filterSchema.safeParse({ ...ok, range: ['2025-01-01', '2026-06-01'] }).success).toBe(
      false,
    );
    expect(
      filterSchema.safeParse({ ...ok, entityId: 'abc', range: ['2026-01-01', '2026-02-01'] })
        .success,
    ).toBe(false);
  });
});
