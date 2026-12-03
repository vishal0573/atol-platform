export type VendorStatusName =
  'PENDING_APPROVAL' | 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'BLACKLISTED';
export type VendorAction = 'approve' | 'reject' | 'suspend' | 'reactivate';

/** Allowed manual transitions (M05-11, product 04 s1.9). BLACKLISTED only leaves through the reinstatement flow (M11). */
export const VENDOR_TRANSITIONS: Record<
  VendorAction,
  Partial<Record<VendorStatusName, VendorStatusName>>
> = {
  approve: { PENDING_APPROVAL: 'ACTIVE' },
  reject: { PENDING_APPROVAL: 'INACTIVE' },
  suspend: { ACTIVE: 'SUSPENDED' },
  reactivate: { SUSPENDED: 'ACTIVE', INACTIVE: 'ACTIVE' },
};

export function nextVendorStatus(
  from: VendorStatusName,
  action: VendorAction,
): VendorStatusName | null {
  return VENDOR_TRANSITIONS[action][from] ?? null;
}

/** Actions that must carry a reason (M14-05). */
export const REASON_REQUIRED: ReadonlySet<VendorAction> = new Set<VendorAction>([
  'reject',
  'suspend',
]);
