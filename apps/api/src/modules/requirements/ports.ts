/**
 * Ports to the supply (matching) and messaging modules, which are built separately. Requirements code depends only
 * on these interfaces; `requirements.module.ts` binds the real services when they exist.
 */

export const MATCHING_SERVICE = Symbol('MATCHING_SERVICE');
export const MESSAGING_SERVICE = Symbol('MESSAGING_SERVICE');

/** Mirror of supply `MatchInput` (docs/architecture/04 section 5). */
export interface MatchingRequest {
  fromLocationId: string;
  toLocationId: string;
  vehicleTypeId: string;
  branchId: string;
  date: Date;
  excludeVendorIds?: string[];
}

export type MatchedSource = 'OWN_FLEET' | 'OWNER' | 'BROKER' | 'BROKER_CUM_OWNER';

export interface MatchedRecipient {
  source: MatchedSource;
  vendorId?: string;
  vehicleId?: string;
  reason: string;
  reasons: string[];
  approved: boolean;
  preferred: boolean;
  score: number;
}

export interface MatchingResponse {
  recipients: MatchedRecipient[];
  notIncluded: MatchedRecipient[];
  warnings: string[];
}

export interface MatchingPort {
  match(input: MatchingRequest): Promise<MatchingResponse>;
}

export type RequirementKind = 'ENQUIRY' | 'PLACEMENT';

export interface RequirementMessage {
  kind: RequirementKind;
  requirementId: string;
  number: string;
  version: number;
  reason: 'POST' | 'EDIT' | 'MANUAL_ADD' | 'CANCEL' | 'EXTEND';
  priority: 'NORMAL' | 'URGENT' | 'CRITICAL';
  /** RequirementRecipient ids to message (one outbound message per row, idempotent per row + version). */
  recipientIds: string[];
}

export interface MessagingPort {
  /** Enqueues the notification jobs; resolves once they are stored (never waits for delivery). */
  enqueueRequirement(message: RequirementMessage): Promise<void>;
}
