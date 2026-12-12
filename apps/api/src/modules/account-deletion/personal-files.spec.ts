import type { FileStoreService } from '../files/file-store.service';
import { AccountDeletionService } from './account-deletion.service';
import { classifyPersonalDocument, personalEntityTypes } from './personal-files';

const ids = { userId: 'u1', employeeId: 'e1', vendorContactId: null, isPartner: false };
const partner = { userId: 'p1', employeeId: null, vendorContactId: 'c1', isPartner: true };
const doc = (o: Record<string, unknown> = {}) => ({
  docType: 'KYC',
  vendorId: null,
  clientId: null,
  uploadedById: 'u1',
  ownerEmployeeId: 'e1',
  ...o,
});

describe('personal file classification', () => {
  it('keeps business documents', () => {
    expect(classifyPersonalDocument(doc({ vendorId: 'v' }), ids)).toBe(false);
    expect(classifyPersonalDocument(doc({ clientId: 'c' }), ids)).toBe(false);
    expect(classifyPersonalDocument(doc({ docType: 'RC' }), ids)).toBe(false);
    expect(classifyPersonalDocument(doc({ docType: 'INSURANCE' }), ids)).toBe(false);
    expect(classifyPersonalDocument(doc({ uploadedById: 'x', ownerEmployeeId: 'y' }), ids)).toBe(
      false,
    );
  });
  it('removes own unlinked identity documents', () => {
    expect(classifyPersonalDocument(doc(), ids)).toBe(true);
    expect(classifyPersonalDocument(doc({ docType: 'PAN', uploadedById: null }), ids)).toBe(true);
    expect(
      classifyPersonalDocument(doc({ uploadedById: 'p1', ownerEmployeeId: null }), partner),
    ).toBe(true);
  });
  it('keeps a paper a staff member only uploaded for someone else', () => {
    expect(classifyPersonalDocument(doc({ docType: 'DL', ownerEmployeeId: null }), ids)).toBe(
      false,
    );
  });
  it('lists the owner records of direct files', () => {
    expect(personalEntityTypes(ids).map((e) => e.entityType)).toEqual(['User', 'Employee']);
  });
});

describe('post-commit object delete', () => {
  it('is best effort and counts removals', async () => {
    const removeBytes = jest
      .fn()
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error('boom'));
    const svc = new AccountDeletionService(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      { removeBytes } as unknown as FileStoreService,
    );
    await expect(svc.removeStoredObjects(['a', 'b', 'c'])).resolves.toBe(1);
    expect(removeBytes).toHaveBeenCalledTimes(3);
  });
});
