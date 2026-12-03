import type { FleetLogWindow, FleetStatusName } from '../domain/fleet-availability';

export type MatchSource = 'OWN_FLEET' | 'OWNER' | 'BROKER' | 'BROKER_CUM_OWNER';

/** Why a recipient was included. The first listed tag of a recipient (`reason`) is the strongest. */
export type MatchReason =
  | 'OWN_FLEET_AVAILABLE'
  | 'ROUTE'
  | 'RETURN_ROUTE'
  | 'ORIGIN_REGION'
  | 'DEST_REGION'
  | 'RETURN_REGION'
  | 'BROKER_LINK';

export interface MatchInput {
  fromLocationId: string;
  toLocationId: string;
  vehicleTypeId: string;
  /** The requirement's branch: drives approved-list ranking and own-fleet proximity. */
  branchId: string;
  /** Loading date/time: own-fleet availability is evaluated at this instant. */
  date: Date;
  excludeVendorIds?: string[];
  /** Only vendors on the approved list of the route for this branch. */
  approvedListOnly?: boolean;
}

export interface MatchRecipient {
  source: MatchSource;
  vendorId?: string;
  vehicleId?: string;
  /** Strongest reason, see `reasons` for every tag (a vendor reached by route and return route carries both). */
  reason: MatchReason;
  reasons: MatchReason[];
  /** On the approved list for the branch (R-15). */
  approved: boolean;
  preferred: boolean;
  /** Ranking score (doc 04 section 5); informational. */
  score: number;
}

export type MatchWarning = 'NO_VENDOR_MATCH' | 'RECIPIENT_LIMIT';

export interface MatchResult {
  /** Own fleet first, then OWNER, BROKER, BROKER_CUM_OWNER. Unique per vendor / vehicle. */
  recipients: MatchRecipient[];
  /** Vendors that qualified but fell over `matching.maxVendorRecipients` ("not included"). */
  notIncluded: MatchRecipient[];
  warnings: MatchWarning[];
}

export interface MatchSettings {
  maxVendorRecipients: number | null;
  ownFleetFirst: boolean;
  includeReturnRoute: boolean;
  regionFallback: boolean;
  preferApprovedFirst: boolean;
  includeLinkedOwners: boolean;
}

export interface ContactRow {
  isActive: boolean;
  waOptInAt: Date | null;
  waOptOutAt: Date | null;
}

export interface VendorRow {
  id: string;
  type: 'OWNER' | 'BROKER' | 'BROKER_OWNER';
  status: 'PENDING_APPROVAL' | 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'BLACKLISTED';
  isActive: boolean;
  deletedAt: Date | null;
  appStatus: 'NOT_INVITED' | 'INVITED' | 'INSTALLED' | 'ACTIVE';
  score: number | null;
  lastActivityAt: Date | null;
  contacts: ContactRow[];
}

export interface VendorRouteRow {
  routeId: string | null;
  originRegionId: string | null;
  destRegionId: string | null;
  /** empty = serves every vehicle type */
  vehicleTypeIds: string[];
  approvedBranchId: string | null;
  isPreferred: boolean;
  isActive: boolean;
  vendor: VendorRow;
}

export interface OwnVehicleRow {
  id: string;
  vehicleTypeId: string;
  isOwnFleet: boolean;
  isActive: boolean;
  deletedAt: Date | null;
  status: FleetStatusName;
  homeBranchId: string | null;
  currentLocationId: string | null;
  homeBranchLocationId: string | null;
  /** when the vehicle last changed status (idle-time tiebreak: longest idle first) */
  statusSince: Date | null;
  logs: FleetLogWindow[];
}

/** Everything the pure rules need, already loaded; no I/O below this line. */
export interface MatchContext {
  input: MatchInput;
  settings: MatchSettings;
  now: Date;
  routeId: string | null;
  returnRouteId: string | null;
  originRegionIds: ReadonlySet<string>;
  destRegionIds: ReadonlySet<string>;
  ownVehicles: OwnVehicleRow[];
  vendorRoutes: VendorRouteRow[];
  /** active owner_broker_links */
  links: { ownerId: string; brokerId: string }[];
  /** Vendors reached only through a broker link (their own row data, no routes needed). */
  linkedOwners: VendorRow[];
  blockedVendorIds: ReadonlySet<string>;
  blockedVehicleIds: ReadonlySet<string>;
}
