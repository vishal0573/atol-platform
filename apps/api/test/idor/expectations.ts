import type { Fixtures, Side } from './fixtures';

/**
 * The IDOR expectation table. Every registered, non-public route that has a path parameter MUST have an entry
 * (the suite fails otherwise, so a new route cannot ship unchecked), keyed by the path pattern relative to
 * `/api/v1` (optionally `METHOD /path` to override the path entry for one verb).
 *
 *   scoped  Records belong to a branch / owner. A staff caller scoped to the other branch must get 404 (never 403
 *           or 200) and the database must stay unchanged. Where a route has two entity parameters, the "foreign
 *           child under my own parent" combination must be 404 too.
 *   vendor  Partner routes. A partner holding another vendor's session must get 404 on this vendor's records.
 *   shared  Not branch-owned by design. `why` is mandatory; permission and anonymous checks still run.
 */
export type Mode = 'scoped' | 'vendor' | 'shared';
/** A key of Side, or `=literal`. */
export type Ref = keyof Side | `=${string}`;
export type BodyFn = (fx: Fixtures, s: Side) => Record<string, unknown>;

export interface Spec {
  mode: Mode;
  p: Record<string, Ref>;
  why?: string;
  body?: BodyFn;
  query?: Record<string, string>;
  /** Skip the cross-parent combination (the second entity parameter is not a child of the first). */
  noCross?: boolean;
  /** Skip the second-branch positive control (the route has no safe read for the caller). */
  positive?: boolean;
  /** Extra statuses an out-of-scope caller may get because a global switch answers before the lookup (no existence leak). */
  alsoOk?: number[];
  /** Out-of-scope caller: default is the all-permission probe of branch B; `bmB` is a seeded Branch Manager role of branch B. */
  as?: 'bmB';
}

const sc = (p: Spec['p'], extra: Partial<Spec> = {}): Spec => ({ mode: 'scoped', p, ...extra });
const vn = (p: Spec['p'], extra: Partial<Spec> = {}): Spec => ({ mode: 'vendor', p, ...extra });
const sh = (why: string, p: Spec['p'] = {}, extra: Partial<Spec> = {}): Spec => ({
  mode: 'shared',
  p,
  why,
  ...extra,
});

const MASTER =
  'Reference / master data, readable company-wide by design (doc 03 section 4.1: masters.view).';
const ADMIN_CFG =
  'System configuration, not business data; gated by an admin-only permission (doc 03 section 4.1).';
const ORG_TREE =
  'Org structure (zones, regions) is readable by every org.view holder (doc 03 4.1); writes need org.manage, which only company-level roles hold.';
const MAILBOX_ADMIN =
  'Mailbox administration (email.connect, system administrator only); mailboxes are company-level connectors, not branch data (doc 03 4.3). Thread access is scoped separately.';

export const SPECS: Record<string, Spec> = {
  // ----- org -----
  '/zones/:id': sh(ORG_TREE, { id: 'zoneId' }),
  '/regions/:id': sh(ORG_TREE, { id: 'regionId' }),
  '/branches/:id': sc({ id: 'branchId' }),
  '/branches/:id/calendar/add-working-minutes': sc(
    { id: 'branchId' },
    { query: { from: '2026-01-05T04:00:00.000Z', minutes: '30' } },
  ),
  '/branches/:id/calendar/is-working': sc(
    { id: 'branchId' },
    { query: { at: '2026-01-05T04:00:00.000Z' } },
  ),
  '/branches/:id/coverage': sc({ id: 'branchId' }, { body: () => ({ items: [] }) }),
  '/branches/:id/working-hours': sc(
    { id: 'branchId' },
    { body: () => ({ days: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, isOff: true })) }) },
  ),
  '/org/branches/:branchId/escalation-chain': sc({ branchId: 'branchId' }),
  '/org/escalation-chain/:employeeId': sc({ employeeId: 'employeeId' }),
  '/employees/:id': sc({ id: 'employeeId' }),
  '/employees/:id/branches': sc({ id: 'employeeId' }, { body: () => ({ branches: [] }) }),
  '/employees/:id/deactivate': sc({ id: 'employeeId' }),
  '/employees/:id/delegations': sc(
    { id: 'employeeId' },
    {
      body: (fx) => ({
        delegateId: fx.B.employeeId,
        fromAt: new Date().toISOString(),
        toAt: new Date(Date.now() + 86_400_000).toISOString(),
      }),
    },
  ),
  '/employees/:id/delegations/:delegationId': sc({
    id: 'employeeId',
    delegationId: 'delegationId',
  }),
  '/holidays/:id': sh(MASTER),
  '/designations/:id': sh(MASTER),
  '/levels/:id': sh(MASTER),
  '/locations/:id': sh(MASTER),
  '/routes/:id': sh(MASTER),
  '/routes/:id/distance': sh(MASTER),
  '/routes/:id/stops': sh(MASTER),
  '/vehicle-types/:id': sh(MASTER),
  '/reason-codes/:id': sh(MASTER),
  '/list-options/:id': sh(MASTER), // admin dropdown values (D-114): company-wide reference data

  // ----- access -----
  '/roles/:id': sh(ADMIN_CFG),
  '/roles/:id/field-groups': sh(ADMIN_CFG),
  '/roles/:id/permissions': sh(ADMIN_CFG),
  '/users/:userId/devices': sc({ userId: 'userId' }),
  '/users/:userId/devices/:deviceId': sc({ userId: 'userId', deviceId: 'deviceRowId' }),
  '/users/:userId/roles': sc({ userId: 'userId' }, { body: () => ({ roles: [] }) }),
  '/users/:userId/sessions/revoke': sc({ userId: 'userId' }),
  // ADMIN role is checked before the lookup (403, no existence leak); no positive control: it would deactivate a fixture user
  '/users/:userId/deactivate': sc(
    { userId: 'userId' },
    { body: () => ({ reason: 'idor probe' }), alsoOk: [403], positive: false },
  ),
  // ADMIN role is checked before the lookup; no positive control: it would replace a fixture user's password
  '/users/:userId/reset-password': sc({ userId: 'userId' }, { alsoOk: [403], positive: false }),
  '/users/:userId/activate': sc({ userId: 'userId' }, { alsoOk: [403], positive: false }),
  '/settings/:key': sh(ADMIN_CFG, { key: '=idor.unknown' }),
  '/feature-flags/:id': sh(ADMIN_CFG, { id: '=idor.unknown' }, { body: () => ({ enabled: true }) }),
  '/scope-requests/:id/close': sh(ADMIN_CFG, { id: '=00000000-0000-4000-8000-000000000000' }),
  // Account deletion requests are company-wide (D-112): admin only, no branch. No positive control: completing one
  // would anonymise a fixture user.
  '/admin/account-deletion-requests/:id/complete': sh(
    ADMIN_CFG,
    { id: '=00000000-0000-4000-8000-000000000000' },
    { positive: false },
  ),
  '/admin/account-deletion-requests/:id/reject': sh(
    ADMIN_CFG,
    { id: '=00000000-0000-4000-8000-000000000000' },
    { body: () => ({ note: 'idor probe' }), positive: false },
  ),
  // Integrations (D-114): company-level connectors, config.manage only. The probe uses an unknown key, which answers
  // 404 before any password check, so the probe user is never locked out and nothing is saved or sent.
  '/admin/integrations/:key': sh(
    ADMIN_CFG,
    { key: '=idor-unknown' },
    { body: () => ({ values: { X: '1' }, currentPassword: 'idor probe' }), positive: false },
  ),
  '/admin/integrations/:key/reveal': sh(
    ADMIN_CFG,
    { key: '=idor-unknown' },
    { body: () => ({ currentPassword: 'idor probe' }), positive: false },
  ),
  '/admin/integrations/:key/test': sh(ADMIN_CFG, { key: '=idor-unknown' }, { positive: false }),
  '/me/devices/:id': sc({ id: 'deviceRowId' }),
  '/me/notifications/:id/ack': sc({ id: 'notificationId' }),
  '/me/notifications/:id/read': sc({ id: 'notificationId' }),
  '/messages/:id/seen': sh(
    'Own push messages only: the lookup is by recipient user, so any other id answers 404 and changes nothing (test/push-seen.e2e-spec.ts).',
    { id: '=00000000-0000-4000-8000-000000000000' },
    { positive: false },
  ),
  '/help/tour/:code/finish': sh(
    'Own help-tour progress of the caller; the :code is a catalogue key, not a record.',
    { code: '=idor' },
  ),
  '/pincodes/:pin': sh('Public postal-code reference data.', { pin: '=400001' }),
  '/geo/pin/:pin': sh('Public postal-code reference data.', { pin: '=400001' }),

  // ----- clients -----
  '/clients/:id': sh(
    'Clients are company-visible to marketing and ops (doc 06 3.2: Client scope is configurable); outstanding is masked by field group, checked separately.',
    { id: 'clientId' },
  ),
  '/clients/:id/contacts': sh('Client master, company-visible (see /clients/:id).', {
    id: 'clientId',
  }),
  '/clients/:id/contacts/:contactId': sh('Client master, company-visible (see /clients/:id).', {
    id: 'clientId',
    contactId: 'clientContactId',
  }),

  // ----- enquiries -----
  '/enquiries/:id': sc({ id: 'enquiryId' }),
  'DELETE /enquiries/:id': sc({ id: 'enquiryId' }),
  '/enquiries/:id/quotes': sc({ id: 'enquiryId' }),
  '/enquiries/:id/quotes/export': sc({ id: 'enquiryId' }),
  '/enquiries/:id/recipients': sc(
    { id: 'enquiryId' },
    { body: (fx) => ({ vendorIds: [fx.B.vendorId] }) },
  ),
  '/enquiries/:id/recipients/:recipientId': sc({
    id: 'enquiryId',
    recipientId: 'enquiryRecipientId',
  }),
  '/enquiries/:id/timeline': sc({ id: 'enquiryId' }),
  '/enquiries/by-number/:number': sc({ number: 'enquiryNumber' }),
  '/enquiries/:id/cancel': sc(
    { id: 'enquiryId' },
    { body: (fx) => ({ reasonCodeId: fx.reasonId }) },
  ),
  '/enquiries/:id/close': sc(
    { id: 'enquiryId' },
    { body: (fx) => ({ outcome: 'LOST', reasonCodeId: fx.reasonId }) },
  ),
  '/enquiries/:id/convert': sc(
    { id: 'enquiryId' },
    { body: (_fx, s) => ({ lines: [{ enquiryLineId: s.enquiryLineId, qty: 1 }] }) },
  ),
  '/enquiries/:id/copy': sc({ id: 'enquiryId' }),
  // the enquiry is resolved in scope first, so an out-of-scope caller gets 404 whatever the file id
  '/enquiries/:id/attachments/:fileId': sc(
    { id: 'enquiryId', fileId: '=00000000-0000-4000-8000-000000000000' },
    { noCross: true, positive: false },
  ),
  '/enquiries/:id/attachments/:fileId/link': sc(
    { id: 'enquiryId', fileId: '=00000000-0000-4000-8000-000000000000' },
    { noCross: true, positive: false },
  ),
  '/enquiries/:id/extend-deadline': sc(
    { id: 'enquiryId' },
    { body: () => ({ quoteDeadlineAt: new Date(Date.now() + 9 * 3_600_000).toISOString() }) },
  ),
  '/enquiries/:id/pause': sc(
    { id: 'enquiryId' },
    { body: (fx) => ({ reasonCodeId: fx.reasonId }) },
  ),
  '/enquiries/:id/post': sc({ id: 'enquiryId' }),
  '/enquiries/:id/rate-sent': sc({ id: 'enquiryId' }, { body: () => ({ channel: 'PHONE' }) }),
  '/enquiries/:id/reopen': sc(
    { id: 'enquiryId' },
    { as: 'bmB', body: () => ({ reason: 'idor probe' }) },
  ),
  '/enquiries/:id/resume': sc({ id: 'enquiryId' }),
  '/enquiries/:id/schedule': sc(
    { id: 'enquiryId' },
    { body: () => ({ postAt: new Date(Date.now() + 86_400_000).toISOString() }) },
  ),
  '/enquiries/:id/unschedule': sc({ id: 'enquiryId' }),

  // ----- placements -----
  '/placements/:id': sc({ id: 'placementId' }),
  '/placements/:id/allocations': sc({ id: 'placementId' }, { body: () => ({ source: 'BROKER' }) }),
  '/placements/:id/allocations/:lineNo': sc({ id: 'placementId', lineNo: '=1' }),
  '/placements/:id/allocations/:lineNo/back-out': sc(
    { id: 'placementId', lineNo: '=1' },
    { body: (fx) => ({ reasonCodeId: fx.reasonId }) },
  ),
  '/placements/:id/allocations/:lineNo/confirm': sc({ id: 'placementId', lineNo: '=1' }),
  '/placements/:id/quotes': sc({ id: 'placementId' }),
  '/placements/:id/quotes/export': sc({ id: 'placementId' }),
  '/placements/:id/recipients': sc(
    { id: 'placementId' },
    { body: (fx) => ({ vendorIds: [fx.B.vendorId] }) },
  ),
  '/placements/:id/recipients/:recipientId': sc({
    id: 'placementId',
    recipientId: 'placementRecipientId',
  }),
  '/placements/:id/timeline': sc({ id: 'placementId' }),
  '/placements/:id/tokens': sc({ id: 'placementId' }, { alsoOk: [409] }),
  '/placements/:id/tokens/:tokenId/reveal': sc({ id: 'placementId', tokenId: 'placementTokenId' }),
  '/placements/by-number/:number': sc({ number: 'placementNumber' }),
  '/placements/:id/cancel': sc(
    { id: 'placementId' },
    { body: (fx) => ({ reasonCodeId: fx.reasonId }) },
  ),
  '/placements/:id/complete': sc({ id: 'placementId' }),
  '/placements/:id/confirm': sc({ id: 'placementId' }),
  '/placements/:id/extend-deadline': sc(
    { id: 'placementId' },
    {
      body: () => ({
        reason: 'idor probe',
        quoteDeadlineAt: new Date(Date.now() + 9 * 3_600_000).toISOString(),
      }),
    },
  ),
  '/placements/:id/fail': sc(
    { id: 'placementId' },
    { body: (fx) => ({ reasonCodeId: fx.reasonId }) },
  ),
  '/placements/:id/feedback-request': sc({ id: 'placementId' }),
  '/placements/:id/post': sc({ id: 'placementId' }),

  // ----- quotes -----
  '/quotes/:id': sc({ id: 'quoteId' }),
  '/quotes/:id/revisions': sc({ id: 'quoteId' }),
  '/quotes/:id/select': sc({ id: 'quoteId' }),
  '/quotes/:id/withdraw': sc({ id: 'quoteId' }),
  '/quotes/import/:id': sc({ id: 'quoteImportId' }),
  '/quotes/import/:id/error-file': sc({ id: 'quoteImportId' }, { positive: false }),
  '/quotes/import/:id/approve': sc({ id: 'quoteImportId' }),
  '/quotes/import/:id/reject': sc({ id: 'quoteImportId' }),

  // ----- tasks, follow-ups, escalation -----
  '/tasks/:id': sc({ id: 'taskId' }),
  '/tasks/:id/acknowledge': sc({ id: 'taskId' }),
  '/tasks/:id/complete': sc({ id: 'taskId' }),
  '/tasks/:id/escalate': sc({ id: 'taskId' }, { body: () => ({ reason: 'idor probe' }) }),
  '/tasks/:id/escalations/:level/acknowledge': sc({ id: 'escalationTaskId', level: '=1' }),
  '/tasks/:id/pause': sc({ id: 'taskId' }, { body: (fx) => ({ reasonCodeId: fx.reasonId }) }),
  '/tasks/:id/reassign': sc(
    { id: 'taskId' },
    { body: (fx) => ({ assigneeId: fx.B.employeeId, reason: 'idor probe' }) },
  ),
  '/tasks/:id/resume': sc({ id: 'taskId' }),
  '/follow-ups/:id': sc({ id: 'followUpId' }),
  '/follow-ups/:id/cancel': sc({ id: 'followUpId' }),
  '/follow-ups/:id/done': sc({ id: 'followUpId' }),

  // ----- supply -----
  '/vendors/:id': sc({ id: 'vendorId' }),
  '/vendors/:id/contacts': sc(
    { id: 'vendorId' },
    { body: () => ({ name: 'Idor Probe', mobile: '9876500000' }) },
  ),
  '/vendors/:id/contacts/:contactId': sc({ id: 'vendorId', contactId: 'vendorContactId' }),
  '/vendors/:id/owners': sc({ id: 'vendorId' }, { body: () => ({ ownerIds: [] }) }),
  '/vendors/:id/routes': sc({ id: 'vendorId' }, { body: () => ({ routes: [] }) }),
  '/vendors/:id/scorecard': sc({ id: 'vendorId' }),
  '/vendors/:id/approve': sc({ id: 'vendorId' }),
  '/vendors/:id/reactivate': sc({ id: 'vendorId' }),
  '/vendors/:id/reject': sc({ id: 'vendorId' }),
  '/vendors/:id/suspend': sc({ id: 'vendorId' }),
  '/drivers/:id': sc({ id: 'driverId' }),
  '/vehicles/:id': sc({ id: 'vehicleId' }),
  '/vehicles/:id/verify': sc({ id: 'vehicleId' }),
  '/fleet/own/:vehicleId/history': sc({ vehicleId: 'ownFleetVehicleId' }),
  '/fleet/own/:vehicleId/status': sc(
    { vehicleId: 'ownFleetVehicleId' },
    { body: () => ({ status: 'MAINTENANCE' }) },
  ),
  '/analytics/vendor-finder/:vendorId/contact': sh(
    'Vendor finder reads aggregates company-wide for finder.contact holders (doc 06 3.2, R-27).',
    { vendorId: 'vendorId' },
  ),
  '/blacklist/:id': sc({ id: 'blacklistId' }),
  // deadline-extension / costlier-selection requests: invisible requirement = 404; the decision would change the fixture
  '/approvals/:id/approve': sc({ id: 'approvalId' }, { positive: false }),
  '/approvals/:id/reject': sc({ id: 'approvalId' }, { positive: false }),
  '/approvals/:id/cancel': sc({ id: 'approvalId' }, { positive: false }),
  // releases a stuck change-request claim; any other approval type is a 404 for everyone, so nothing leaks
  '/approvals/:id/release-claim': sc(
    { id: 'approvalId' },
    { positive: false, body: () => ({ reason: 'idor probe' }) },
  ),
  '/blacklist/:id/approve': sc({ id: 'blacklistId' }),
  '/blacklist/:id/reinstate': sc({ id: 'blacklistId' }),
  '/blacklist/:id/reinstate/reject': sc(
    { id: 'blacklistId' },
    { body: () => ({ note: 'idor probe' }) },
  ),
  '/blacklist/:id/reject': sc({ id: 'blacklistId' }, { body: () => ({ note: 'idor probe' }) }),
  '/blacklist/:id/request-reinstatement': sc(
    { id: 'blacklistId' },
    { body: () => ({ reason: 'idor probe' }) },
  ),

  // ----- messaging, WhatsApp, email -----
  '/messages/:id': sc({ id: 'messageId' }),
  '/messages/:id/retry': sc({ id: 'messageId' }),
  '/message-templates/:id': sh('Template catalogue, company-wide (comms.templates).', {
    id: 'messageTemplateId',
  }),
  '/message-templates/:id/preview': sh('Template catalogue, company-wide (comms.templates).', {
    id: 'messageTemplateId',
  }),
  '/message-templates/:id/submit': sh('Template catalogue, company-wide (comms.templates).', {
    id: 'messageTemplateId',
  }),
  '/quick-replies/:id': sh('Quick-reply catalogue, company-wide (comms.templates).', {
    id: 'quickReplyId',
  }),
  '/wa/templates/:id/preview': sh('Template catalogue, company-wide.', { id: 'messageTemplateId' }),
  '/wa/conversations/:id': sc({ id: 'waConversationId' }),
  '/wa/conversations/:id/assign': sc({ id: 'waConversationId' }),
  '/wa/conversations/:id/link': sc({ id: 'waConversationId' }),
  '/wa/conversations/:id/messages': sc({ id: 'waConversationId' }),
  '/wa/conversations/:id/read': sc({ id: 'waConversationId' }),
  '/wa/conversations/:id/reopen': sc({ id: 'waConversationId' }),
  '/wa/conversations/:id/resolve': sc({ id: 'waConversationId' }),
  '/wa/messages/:id/extract-rate': sc({ id: 'waMessageId' }),
  '/wa/rate-drafts/:id/dismiss': sc({ id: 'rateDraftId' }),
  '/email/accounts/:id': sh(MAILBOX_ADMIN, { id: 'emailAccountId' }),
  '/email/accounts/:id/disconnect': sh(
    MAILBOX_ADMIN,
    { id: 'emailAccountId' },
    { body: () => ({ reason: 'idor probe' }) },
  ),
  '/email/accounts/:id/reveal-secret': sh(
    MAILBOX_ADMIN,
    { id: 'emailAccountId' },
    { body: () => ({ currentPassword: 'idor probe' }) },
  ),
  '/email/accounts/:id/sync': sh(MAILBOX_ADMIN, { id: 'emailAccountId' }),
  '/email/attachments/:id/download': sc({ id: 'emailAttachmentId' }, { positive: false }),
  '/email/messages/:id': sc({ id: 'emailMessageId' }),
  '/email/messages/:id/send': sc({ id: 'emailMessageId' }),
  '/email/threads/:id': sc({ id: 'emailThreadId' }),
  '/email/threads/:id/assign': sc(
    { id: 'emailThreadId' },
    { body: (fx) => ({ employeeId: fx.B.employeeId }) },
  ),
  '/email/threads/:id/category': sc(
    { id: 'emailThreadId' },
    { body: () => ({ category: 'OTHER' }) },
  ),
  '/email/threads/:id/create-enquiry': sc(
    { id: 'emailThreadId' },
    { body: (fx) => ({ type: 'SINGLE', clientId: fx.A.clientId }) },
  ),
  '/email/threads/:id/draft': sc({ id: 'emailThreadId' }),
  '/email/threads/:id/extract': sc({ id: 'emailThreadId' }),
  '/email/threads/:id/link': sc({ id: 'emailThreadId' }),
  '/email/threads/:id/messages': sc(
    { id: 'emailThreadId' },
    { body: () => ({ body: 'idor probe' }) },
  ),
  '/email/threads/:id/notes': sc({ id: 'emailThreadId' }, { body: () => ({ body: 'idor probe' }) }),
  '/email/threads/:id/pause': sc(
    { id: 'emailThreadId' },
    { body: () => ({ reason: 'idor probe' }) },
  ),
  '/email/threads/:id/resume': sc({ id: 'emailThreadId' }),
  '/email/threads/:id/status': sc({ id: 'emailThreadId' }, { body: () => ({ status: 'CLOSED' }) }),
  '/email/threads/:id/summarise': sc({ id: 'emailThreadId' }),

  // ----- documents, announcements, audit, imports, reports -----
  '/documents/:id': sc({ id: 'documentId' }),
  '/documents/:id/link': sc({ id: 'documentId' }),
  '/announcements/:id': sc({ id: 'announcementId' }),
  '/announcements/:id/attachment': sc({ id: 'announcementId' }, { positive: false }),
  '/announcements/:id/reads': sc({ id: 'announcementId' }),
  '/announcements/:id/read': sc({ id: 'announcementId' }),
  '/announcements/:id/remind': sc({ id: 'announcementId' }),
  '/announcements/:id/withdraw': sc({ id: 'announcementId' }),
  '/help-videos/:id': sh('Help-video library, company-wide.', { id: 'helpVideoId' }),
  '/help-videos/:id/file': sh('Help-video library, company-wide.', { id: 'helpVideoId' }),
  '/audit/:id': sc({ id: 'auditId' }),
  '/audit/records/:entity/:id': sc({ entity: '=Vendor', id: 'vendorId' }),
  '/imports/:id': sc({ id: 'importBatchId' }),
  '/imports/:id/approve': sc({ id: 'importBatchId' }),
  '/imports/:id/error-file': sc({ id: 'importBatchId' }, { positive: false }),
  '/imports/:id/reject': sc({ id: 'importBatchId' }),
  '/imports/templates/:type': sh('Static import template download; no record.', {
    type: '=clients',
  }),
  '/imports/:type': sh('Upload of a new batch; :type is a catalogue key, not a record.', {
    type: '=clients',
  }),
  '/rates/import/:batchId/unresolved': sc({ batchId: 'rateImportId' }),
  '/report-schedules/:id': sc({ id: 'reportScheduleId' }),
  '/report-schedules/:id/run': sc({ id: 'reportScheduleId' }),
  '/report-schedules/:id/runs': sc({ id: 'reportScheduleId' }),
  '/registers/:name': sh('Register catalogue key; rows are scoped inside the query, not by id.', {
    name: '=enquiries',
  }),
  '/registers/:name/export': sh(
    'Register catalogue key; rows are scoped inside the query, not by id.',
    { name: '=enquiries' },
  ),
  '/dashboards/:kind': sh('Dashboard kind key; data is scoped inside the query.', {
    kind: '=branch',
  }),
  '/scorecards/:subjectType/:subjectId': sc({
    subjectType: '=VENDOR',
    subjectId: 'scorecardVendorId',
  }),
  '/scorecards/:subjectType/:subjectId/refresh': sc({
    subjectType: '=VENDOR',
    subjectId: 'scorecardVendorId',
  }),
  '/ai/requests/:id/outcome': sh(
    'Own AI request only, or an AI administrator (config.ai): the probe role holds config.ai, so the plain-user case is a dedicated test below.',
    { id: 'aiRequestId' },
    { body: () => ({ outcome: 'ACCEPTED' }) },
  ),
  '/admin/webhook-events/:id/replay': sh(ADMIN_CFG, { id: 'webhookEventId' }),
  '/integration/legacy/sync-logs/:id': sh(
    'Integration monitor is company-wide (integration.view).',
    { id: 'legacySyncLogId' },
  ),
  '/integration/legacy/sync-logs/:id/retry': sh(
    'Integration monitor is company-wide (integration.manage).',
    { id: 'legacySyncLogId' },
  ),

  // ----- partner (vendor) routes -----
  '/vendor/quotes/:id': vn({ id: 'quoteId' }),
  '/vendor/quotes/:id/withdraw': vn({ id: 'quoteId' }),
  '/vendor/quotes/for/:kind/:id': vn({ kind: '=placement', id: 'placementId' }),
  '/vendor/requirements/:kind/:id': vn({ kind: '=placement', id: 'placementId' }),
  '/vendor/vehicles/:id/availability': vn(
    { id: 'vehicleId' },
    { body: () => ({ available: false }) },
  ),
  '/vendor/requirements/placement/:id/allocations/:lineNo': vn(
    { id: 'placementId', lineNo: '=1' },
    {
      body: () => ({
        vehicleRegNo: 'MH12AB1234',
        driverName: 'Idor Driver',
        driverMobile: '9876500001',
      }),
    },
  ),
  '/vendor/requirements/placement/:id/allocations/:lineNo/decline': vn({
    id: 'placementId',
    lineNo: '=1',
  }),
};
