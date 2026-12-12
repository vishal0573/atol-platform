/**
 * Which stored files are PERSONAL to a person whose account is deleted (D-112). Everything else stays.
 *
 * Personal:
 * - a file whose owner record is the user, employee or vendor contact itself (FileObject.entityType User / Employee /
 *   VendorContact + entityId): profile photo, selfie, any identity image attached straight to the person;
 * - an identity Document (KYC, DL, PAN) linked to no vendor and no client that is the person's own: owned by their
 *   employee record, or uploaded by them when they are a partner (partners upload their own papers). A paper a staff
 *   member merely uploaded for someone else is not theirs and stays.
 * Business (kept): documents attached to a vendor or client (RC, insurance, permit, GST, company PAN, agreements),
 * enquiry attachments, imports, email attachments, WhatsApp media, blacklist evidence, reports, help videos.
 */
export const PERSONAL_DOC_TYPES: readonly string[] = ['KYC', 'DL', 'PAN'];

export interface PersonIds {
  userId: string;
  employeeId: string | null;
  vendorContactId: string | null;
  /** Partner (vendor-side) account: documents they uploaded are their own. */
  isPartner: boolean;
}

export function personalEntityTypes(ids: PersonIds): { entityType: string; entityId: string }[] {
  return [
    { entityType: 'User', entityId: ids.userId },
    ...(ids.employeeId ? [{ entityType: 'Employee', entityId: ids.employeeId }] : []),
    ...(ids.vendorContactId
      ? [{ entityType: 'VendorContact', entityId: ids.vendorContactId }]
      : []),
  ];
}

export function classifyPersonalDocument(
  d: {
    docType: string;
    vendorId: string | null;
    clientId: string | null;
    uploadedById: string | null;
    ownerEmployeeId: string | null;
  },
  ids: PersonIds,
): boolean {
  if (d.vendorId || d.clientId) return false;
  if (!PERSONAL_DOC_TYPES.includes(d.docType)) return false;
  if (ids.employeeId && d.ownerEmployeeId === ids.employeeId) return true;
  return ids.isPartner && d.uploadedById === ids.userId;
}
