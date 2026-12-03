import type { FleetStatus } from '../supply/api';

export interface FleetLogWindow {
  id: string;
  vehicleId: string;
  status: FleetStatus;
  locationId: string | null;
  driverId: string | null;
  fromAt: string;
  toAt: string | null;
  updatedBy: string | null;
  createdAt: string;
}

export interface FleetBoardRow {
  id: string;
  regNo: string;
  vehicleType: { id: string; category: string; name: string };
  homeBranch: { id: string; code: string; name: string } | null;
  currentLocation: { id: string; name: string } | null;
  status: FleetStatus;
  effectiveStatus: FleetStatus;
  lastUpdatedAt: string | null;
  stale: boolean;
  blacklisted: boolean;
  upcomingWindows: FleetLogWindow[];
}

export type MatchSource = 'OWN_FLEET' | 'OWNER' | 'BROKER' | 'BROKER_CUM_OWNER';
export interface MatchRecipient {
  source: MatchSource;
  vendorId?: string;
  /** Firm name and registration number, resolved by the API (no per-row fetching). */
  vendorName?: string | null;
  vehicleId?: string;
  vehicleRegNo?: string | null;
  reason: string;
  reasons: string[];
  approved: boolean;
  preferred: boolean;
  score: number;
}
export interface MatchResult {
  recipients: MatchRecipient[];
  notIncluded: MatchRecipient[];
  warnings: ('NO_VENDOR_MATCH' | 'RECIPIENT_LIMIT')[];
}
