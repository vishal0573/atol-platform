import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '@/test/utils';
import type * as ApiModule from './api';
import type { ImportBatch, ImportType } from './api';
import ImportWizardPage from './ImportWizard';

const fetchImportTypes = vi.fn();
const uploadImport = vi.fn();
const fetchImport = vi.fn();
const approveImport = vi.fn();
vi.mock('./api', async (orig) => ({
  ...(await orig<typeof ApiModule>()),
  fetchImportTypes: () => fetchImportTypes(),
  uploadImport: (...a: unknown[]) => uploadImport(...a),
  fetchImport: (...a: unknown[]) => fetchImport(...a),
  approveImport: (...a: unknown[]) => approveImport(...a),
  rejectImport: vi.fn(),
}));

const type: ImportType = {
  type: 'locations',
  loadOrder: 3,
  permission: 'masters.manage',
  columns: [{ key: 'name', required: true, example: 'Bengaluru' }],
  ready: true,
  missingPrerequisites: [],
  lastCommitted: null,
};
const batch = (over: Partial<ImportBatch> = {}): ImportBatch => ({
  id: 'b1',
  type: 'locations',
  status: 'VALIDATED',
  fileName: 'loc.csv',
  totalRows: 3,
  validRows: 3,
  errorRows: 0,
  duplicateRows: 0,
  warningCount: 0,
  errorFileId: null,
  canApprove: true,
  committedAt: null,
  createdAt: '2026-12-03T05:00:00Z',
  sameFileCommittedBefore: null,
  prerequisitesSkipped: null,
  result: null,
  failure: null,
  columns: ['name'],
  preview: [{ row: 2, status: 'VALID', values: { name: 'Pune' } }],
  errors: [],
  warnings: [],
  ...over,
});

const page = (route: string) =>
  renderWithProviders(
    <Routes>
      <Route path="/admin/imports/new/:type" element={<ImportWizardPage />} />
      <Route path="/admin/imports/:id" element={<ImportWizardPage />} />
    </Routes>,
    route,
  );

describe('import wizard', () => {
  beforeEach(() => {
    [fetchImportTypes, uploadImport, fetchImport, approveImport].forEach((m) => m.mockReset());
    fetchImportTypes.mockResolvedValue([type]);
  });

  it('moves template -> upload -> review after a successful upload', async () => {
    uploadImport.mockResolvedValue(batch());
    fetchImport.mockResolvedValue(batch());
    page('/admin/imports/new/locations');

    expect(await screen.findByText('Columns in the template')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Continue to upload' }));
    const start = screen.getByRole('button', { name: 'Upload and check' });
    expect(start).toBeDisabled();

    const file = new File(['name\nPune'], 'loc.csv', { type: 'text/csv' });
    await userEvent.upload(document.querySelector('input[type=file]')!, file);
    await waitFor(() => expect(start).toBeEnabled());
    await userEvent.click(start);

    expect(
      await screen.findByText('No errors found. You can approve this import.'),
    ).toBeInTheDocument();
    expect(uploadImport).toHaveBeenCalledWith('locations', file, undefined, expect.any(Function));
  });

  it('rejects a wrong file type on the client without calling the API', async () => {
    page('/admin/imports/new/locations');
    await userEvent.click(await screen.findByRole('button', { name: 'Continue to upload' }));
    const bad = new File(['x'], 'notes.pdf', { type: 'application/pdf' });
    await userEvent.upload(document.querySelector('input[type=file]')!, bad, {
      applyAccept: false,
    });
    expect(
      await screen.findByText('This file type is not allowed. Use .xlsx or .csv.'),
    ).toBeInTheDocument();
    expect(uploadImport).not.toHaveBeenCalled();
  });

  it('blocks approval while rows have errors and shows the did-you-mean hint', async () => {
    fetchImport.mockResolvedValue(
      batch({
        errorRows: 1,
        canApprove: false,
        errors: [
          {
            row: 3,
            column: 'city',
            code: 'LOCATION_NOT_FOUND',
            params: { value: 'Bangalor', suggestion: 'Bengaluru (Karnataka)' },
            message: 'x',
            hint: 'y',
          },
        ],
      }),
    );
    page('/admin/imports/b1');
    expect(await screen.findByText('City "Bangalor" was not found')).toBeInTheDocument();
    expect(screen.getByText('Did you mean Bengaluru (Karnataka)?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Approve import' })).toBeDisabled();
  });

  it('approves after confirmation and shows the result step', async () => {
    fetchImport.mockResolvedValue(batch({ duplicateRows: 1 }));
    approveImport.mockResolvedValue(
      batch({
        status: 'COMMITTED',
        result: { created: 2, updated: 0, skipped: 1, onDuplicate: 'skip' },
      }),
    );
    page('/admin/imports/b1');
    await userEvent.click(await screen.findByRole('button', { name: 'Approve import' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.click(
      Array.from(dialog.querySelectorAll('button')).find(
        (b) => b.textContent === 'Approve import',
      )!,
    );
    expect(await screen.findByText('Import complete')).toBeInTheDocument();
    expect(approveImport).toHaveBeenCalledWith('b1', 'skip');
  });
});
