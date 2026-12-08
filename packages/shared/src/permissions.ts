// Permission codes from docs/product/03-roles-permissions.md §4 (module.action).
// Keep in sync with the product doc; the API seeds these into the permissions table.
export const PERMISSIONS = [
  'access.approvals',
  'access.field_groups',
  'access.roles',
  'access.sessions',
  'ai.ask',
  'ai.briefing',
  'ai.use',
  'analytics.advanced',
  'analytics.config',
  'analytics.funnels',
  'announce.read',
  'announce.send',
  'audit.record_history',
  'audit.view',
  'blacklist.approve',
  'blacklist.request',
  'blacklist.view',
  'clients.manage',
  'clients.view',
  'comms.cost',
  'comms.preferences',
  'comms.templates',
  'config.ai',
  'config.flags',
  'config.manage',
  'dashboards.view',
  'docs.manage',
  'email.connect',
  'email.inbox',
  'email.reply',
  'email.report',
  'employees.delegate',
  'employees.manage',
  'enquiries.client_rate',
  'enquiries.close',
  'enquiries.convert',
  'enquiries.create',
  'enquiries.post',
  'enquiries.rate_sent',
  'enquiries.view',
  'export.run',
  'feedback.view',
  'finder.contact',
  'finder.view',
  'import.run',
  'integration.manage',
  'integration.view',
  'maps.view',
  'masters.manage',
  'masters.view',
  'org.levels',
  'org.manage',
  'org.view',
  'ownfleet.update',
  'placements.allocate',
  'placements.confirm',
  'placements.create',
  'placements.fail',
  'placements.own_fleet',
  'placements.view',
  'quotes.adoption',
  'quotes.approve_variance',
  'quotes.assist',
  'quotes.late',
  'quotes.select',
  'quotes.submit',
  'quotes.view_all',
  'rates.analysis',
  'rates.import',
  'rates.view',
  'reports.export',
  'reports.registers',
  'reports.schedule',
  'scores.config',
  'scores.league',
  'scores.view',
  'supply.edit_recipients',
  'supply.view_eligible_vendors',
  'tasks.ack',
  'tasks.escalate',
  'tasks.pause',
  'tasks.reassign',
  'tasks.sla_report',
  'tasks.view',
  'vendors.approve',
  'vendors.create',
  'vendors.manage',
  'vendors.view',
  'wa.inbox',
  'wa.reply',
  'wa.report',
] as const;

export type PermissionCode = (typeof PERMISSIONS)[number];

export function isPermissionCode(value: string): value is PermissionCode {
  return (PERMISSIONS as readonly string[]).includes(value);
}

/**
 * Doc 03 gives `employees.manage` to the CMO and CFO as "S" (own record only): they may correct their own contact
 * details, never create, transfer or deactivate employees. A user who also holds one of the full-manager roles
 * (administrator, branch manager within the branch) is not limited. The API enforces it; the web hides the actions.
 */
export const EMPLOYEE_OWN_RECORD_ROLES: readonly string[] = ['CMO', 'CFO'];
const EMPLOYEE_FULL_MANAGER_ROLES: readonly string[] = ['ADMIN', 'BRANCH_MANAGER'];

export function employeesOwnRecordOnly(roleCodes: readonly string[]): boolean {
  return (
    roleCodes.some((r) => EMPLOYEE_OWN_RECORD_ROLES.includes(r)) &&
    !roleCodes.some((r) => EMPLOYEE_FULL_MANAGER_ROLES.includes(r))
  );
}

/**
 * Doc 03 "A" cells: the MD and Director hold these codes only to propose a change; the change is applied after another
 * approver (administrator, or the other of MD / Director) decides it (G1, D-91). Direct writes by such a user are refused.
 */
export const CHANGE_APPROVAL_CODES: readonly PermissionCode[] = [
  'access.roles',
  'access.field_groups',
  'config.manage',
  'config.ai',
  'analytics.config',
  'org.manage',
  'org.levels',
  'employees.manage',
];

/** A user whose roles include MD or Director and not the administrator sends admin changes for approval. */
export function needsChangeApproval(roleCodes: readonly string[]): boolean {
  return roleCodes.some((r) => r === 'MD' || r === 'DIRECTOR') && !roleCodes.includes('ADMIN');
}

/**
 * Role and field-group changes (D-97, doc 03 section 6 "ADM -> MD or Director"): the administrator sends these as a change
 * request too, decided by an MD or Director. Its other writes stay direct. Bootstrap exception: while no active MD or
 * Director exists nobody could decide, so the administrator writes directly (audited with that reason).
 */
export const ADMIN_APPROVAL_CODES: readonly PermissionCode[] = [
  'access.roles',
  'access.field_groups',
];

/** A user with the administrator role, who does not send everything for approval like an MD / Director. */
export function isAdminOnly(roleCodes: readonly string[]): boolean {
  return roleCodes.includes('ADMIN') && !needsChangeApproval(roleCodes);
}

/**
 * Permission codes whose writes this user sends as a change request, for the screens (`/me`). `hasApprover` = an active
 * MD or Director exists; without one the administrator's exception applies and the list is empty.
 */
export function changeApprovalCodesFor(
  roleCodes: readonly string[],
  hasApprover: boolean,
): PermissionCode[] {
  if (needsChangeApproval(roleCodes)) return [...CHANGE_APPROVAL_CODES];
  if (isAdminOnly(roleCodes) && hasApprover) return [...ADMIN_APPROVAL_CODES];
  return [];
}
