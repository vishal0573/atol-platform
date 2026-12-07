import type { DataScope } from '@atol/shared';

/** Resolved data scope (doc 06 section 3.2), computed per principal and cached briefly. */
export interface ResolvedScope {
  scope: DataScope;
  company: boolean;
  zoneIds: string[];
  regionIds: string[];
  branchIds: string[];
  verticalId?: string;
  vendorId?: string;
}

/** The authenticated principal placed on request.user by the JWT strategy. */
export interface AuthUser {
  id: string;
  type: 'STAFF' | 'VENDOR';
  employeeId?: string;
  vendorId?: string;
  deviceId: string;
  roles: string[];
  permissions: ReadonlySet<string>;
  /** Confidential field groups held through roles (client_rate, margin, ...); drives response masking. */
  fieldGroups: ReadonlySet<string>;
  language: 'en' | 'hi';
  /** Set by an administrator's temporary-password reset; every route except the allow-listed ones answers 403. */
  mustChangePassword?: boolean;
  scope: ResolvedScope;
}
