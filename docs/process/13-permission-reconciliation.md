# 13 - Permission reconciliation (doc 03 vs seeded grants)

Internal engineering note. Date: 2026-12-05, updated 2026-12-08 (D-95, D-96, D-97). Scope: the system roles' seeded grants against `docs/product/03-roles-permissions.md` section 4.

## 1. Method

- The matrix was parsed from doc 03 section 4.1 to 4.4 (14 role columns per row; the unit test fails if a row has another column count).
- The seeded grants were taken from source, not from a database: `prisma/seed.ts` (the only deploy-time seed that writes role grants; it runs `seedPermissions`, `seedRoles`, `seedOrg`, `seedMasters`, `seedWhatsAppReference`, `seedS6`, then demo data outside production), with the extra grant tables it merged (`SPRINT5_GRANTS`, `EMAIL_AI_GRANTS`, `S6_GRANTS`, `S6_ANALYTICS_GRANTS`, `rates.view` for all staff, the `views` helper that gave every `*.view` code to MD to BM).
- 198 cells differed (role x code). Result: 133 grants added (120 plain Y / R cells, 3 Marketing S cells that the code scopes, 10 for the new `audit.record_history` code) and 21 removed (plus `wa.report` from the administrator by G10, section 4); the remaining differences are A / S / Config cells decided in section 5.
- Cell reading: `Y`, `Y (scope)` and `R` = granted; `-` = not granted; `A` = needs approval; `S` = own records; `Config` = per deployment.
- Precedence: decision-log entry (D-number) > module acceptance criterion > doc 03. A grant of a code that no route checks is harmless and noted (G8).
- The earlier agent's numbers were partly a parser or database artefact: it reported `audit.record_history` as missing from the seed, but the code did not exist anywhere in the catalogue; the `integration.view` and CFO read grants are real (they came from the `views` helper).

## 2. Single source and how it is applied

- `apps/api/prisma/seed/role-grants.ts` holds the full grant list per system role (`ROLE_GRANTS`), the doc 03 cells that are not plain Y / "-" (`DOC_SPECIAL_CELLS`), and the revoked pairs (`GRANT_REVOKES`). `prisma/seed.ts` reads it; the old per-sprint tables are gone.
- Added grants: idempotent `rolePermission.upsert` in `seedRoles` (runs at every deploy, fresh and existing environments).
- Removed grants: seeds are additive, and earlier sprints removed a grant only by an inline `deleteMany` (`audit.view`); there are no data migrations that touch roles. `applyGrantRevokes` in `seed.ts` deletes the listed pairs once per revoke id (marker row `seed.grant_revokes` in `settings`), only on roles with `isSystem = true`. Custom roles are never touched, and an administrator who deliberately re-grants a code in the portal is not overridden on the next deploy.
- New catalogue code: `audit.record_history` (packages/shared `PERMISSIONS`; rebuild `@atol/shared` before the API).
- Principal cache: changed grants reach logged-in users after the cache time (up to 60 s) or at next login.
- `src/modules/auth/role-grants.spec.ts` parses doc 03 and asserts: every Y / R cell is granted, every "-" cell is not, every A / S / Config cell is listed with the decision, revoked pairs are not granted, the partner role holds no codes, audit.view holders, Finance and CFO have no operational edit codes.

## 3. Grants added (133)

| Code | Roles | Reason / citation |
|---|---|---|
| `audit.record_history` | MD, DIRECTOR, CMO, CFO, VP, GM, ZONAL_HEAD, RM, BRANCH_MANAGER, ADMIN | New catalogue code (doc 03 row, doc 06 s3.1; it was in no code or seed). Y cells granted. `GET /audit/records/:entity/:id` (US-M14-06) uses it since G6; Branch Manager is limited to records inside the branch scope (404 outside). Own-only cells (OPS, MKT, FIN) are not granted (D-91). |
| `blacklist.approve` | MD, DIRECTOR, CMO, VP, GM | Doc 03 Y. D-32: approver is any user at or above the rule rank who is not the requester, enforced by rank in `approval.ts`; the permission is the entry gate (M11 US-02). |
| `blacklist.request` | CMO, ZONAL_HEAD, RM, MKT_EXEC | Doc 03 Y; D-32: "any user holding `blacklist.request`" raises requests. |
| `blacklist.view` | MKT_EXEC, ADMIN | Doc 03 Y (Marketing R, administrator Y). Register read. Widens the administrator to the blacklist register. |
| `clients.manage` | MKT_EXEC | M02 US-M02-06 (Marketing executive adds and updates clients); the Client scope rule (account owner) limits TEAM scope to own and team clients. G7 closed: an own / team-scoped creator is always the account owner, and cannot hand a client to someone else. |
| `comms.preferences` | MD, DIRECTOR, CMO, CFO, VP, GM, ZONAL_HEAD, RM, BRANCH_MANAGER, OPS_EXEC, MKT_EXEC, FIN_EXEC | Doc 03 Y for every staff role. G8 left on purpose: the preference routes (`/notification-preferences`) are also used by partners, whose role holds no codes (doc 03 "S" = own), so they need only a login; this grant is catalogue alignment. |
| `enquiries.client_rate` | MD, DIRECTOR, CFO, FIN_EXEC | Doc 03 Y. Closed by design (G3): client-rate visibility is the `client_rate` field group in the role editor (M12, doc 03 section 5); no route checks this code. Finance executive still lacks the field group (field groups are outside this reconciliation). |
| `enquiries.close` | DIRECTOR | Doc 03 Y for the Director. |
| `placements.allocate` | ZONAL_HEAD, RM, MKT_EXEC | Doc 03 Y (Zonal Head, RM, Marketing). Marketing is limited to own and team placements by the Placement owner rule (TEAM scope). |
| `placements.confirm` | ZONAL_HEAD, RM, MKT_EXEC | Doc 03 Y (Zonal Head, RM); Marketing "S (owner)" granted per M04 (Marketing owner marks completed, Q-07), limited by the owner scope rule. |
| `placements.create` | CMO | Doc 03 Y for the CMO. |
| `placements.fail` | DIRECTOR, CMO, ZONAL_HEAD, RM, MKT_EXEC | Doc 03 Y (Director, CMO, Zonal Head, RM); Marketing "S" granted, limited by the owner scope rule. Owner-only write rule of D-30 still applies. |
| `placements.own_fleet` | ZONAL_HEAD, RM | Doc 03 Y for Zonal Head and RM. |
| `quotes.adoption` | MD, DIRECTOR, CMO, VP, GM, ZONAL_HEAD, RM, BRANCH_MANAGER, ADMIN | Doc 03 Y. No route checks this code yet (G8, left: the adoption report US-M13-13 is a separate story); no behaviour change. Widens the administrator to a read-only metric. |
| `quotes.approve_variance` | DIRECTOR, CMO, VP, GM | Doc 03 Y. G9 closed: the costlier-selection approval (D-89) is decided only by holders of this permission, strictly above the requester, never the requester; it is off by default (Q-06). |
| `quotes.assist` | ZONAL_HEAD, RM, MKT_EXEC | Doc 03 Y; R-27 cross-branch assisted quotes (D-30). |
| `quotes.late` | RM, BRANCH_MANAGER, OPS_EXEC, MKT_EXEC | Doc 03 Y. Lets the holder enter a quote the late-quote policy would refuse (`canOverrideLate`); widens quote entry for RM, BM, Ops and Marketing. |
| `quotes.select` | ZONAL_HEAD, RM | Doc 03 Y for Zonal Head and RM. |
| `quotes.view_all` | CFO, VP, GM, ZONAL_HEAD, RM, FIN_EXEC | Doc 03 Y (VP, GM, Zonal Head, RM) and R for CFO and Finance executive. Vendor quotes are shown to them; client rates stay behind the field group, vendor rates behind `rates.view` (both already held). |
| `supply.edit_recipients` | CMO, BRANCH_MANAGER, MKT_EXEC | Doc 03 Y. G8 closed: adding or removing recipients (`POST` / `DELETE` `/enquiries/:id/recipients`, `/placements/:id/recipients`) now needs this code on top of `enquiries.post` / `placements.create`; the holders are the same people, so no one loses access today. |
| `tasks.ack` | GM, ZONAL_HEAD, RM | Doc 03 Y for GM, Zonal Head, RM. D-33: acknowledge, pause, resume and manual escalate all use `tasks.ack`, so these roles can now act on tasks. |
| `tasks.escalate` | MD, DIRECTOR, CMO, VP, GM, ZONAL_HEAD, RM, BRANCH_MANAGER, OPS_EXEC, MKT_EXEC | Doc 03 Y. G8 closed: `POST /tasks/:id/escalate` needs it instead of `tasks.ack` (D-91, replaces the D-33 shortcut). MD, Director, CMO and VP can now escalate a task in their scope. |
| `tasks.pause` | ZONAL_HEAD, RM, BRANCH_MANAGER, OPS_EXEC, MKT_EXEC | Doc 03 Y. G8 closed: `POST /tasks/:id/pause` and `/resume` need it instead of `tasks.ack` (D-91). The General Manager (doc 03 "-") can no longer pause. |
| `tasks.sla_report` | MD, DIRECTOR, CMO, VP, GM, ZONAL_HEAD, RM, BRANCH_MANAGER | Doc 03 Y. G4 closed: `GET /escalations/sla-report` (US-M07-11) needs it. |
| `vendors.create` | MKT_EXEC | Doc 03 Y (pending) for Marketing; same pending-approval flow as Ops (D-32 approvals list). |
| `vendors.manage` | ZONAL_HEAD, RM | Doc 03 Y for Zonal Head and RM (edit vendor, route mapping). `vendors.create` is also granted to them since G2 (section 5). |
| `vendors.view` | MKT_EXEC | Doc 03 Y for Marketing: vendor master list, scoped by the Vendor scope rule (branch). |
| `wa.inbox` | MD, DIRECTOR, CMO, VP, GM, ZONAL_HEAD, RM, MKT_EXEC, ADMIN | Doc 03 Y. Conversations are branch-scoped (WaConversation rule). Widens the administrator to WhatsApp conversations with brokers. |
| `wa.reply` | CMO, ZONAL_HEAD, RM, MKT_EXEC | Doc 03 Y (CMO, Zonal Head, RM, Marketing). |
| `wa.report` | DIRECTOR, CMO, VP, GM, ZONAL_HEAD, RM | Doc 03 Y (Director, CMO, VP, GM, Zonal Head, RM): the WhatsApp response report (US-M17-10). That report is not built, so no route checks the code (G8, left); since G10 the delivery log is `comms.cost`. |

## 4. Grants removed (21, plus one by G10)

| Code | Roles | Reason / citation |
|---|---|---|
| `access.approvals` | VP, GM, BRANCH_MANAGER | Doc 03 "-" for VP, GM, BM (only MD and Director "A", Admin Y). No route uses the code (G8), so no effect. Doc 06 s3.1 (proposal) lists it for them; doc 03 is the matrix. |
| `blacklist.approve` | BRANCH_MANAGER | Doc 03 "-" for BM; D-32: the Branch Manager raises, the RM or higher approves. |
| `blacklist.view` | CFO | Doc 03 "-" for CFO. |
| `enquiries.create` | BRANCH_MANAGER | Doc 03 "-" for Branch Manager. The BM keeps `placements.create`. |
| `feedback.view` | CFO | Doc 03 "-" for CFO. |
| `integration.view` | MD, CMO, CFO, GM, ZONAL_HEAD, RM, BRANCH_MANAGER | Doc 03 and D-69: only Director (R), VP (R, D-69) and Administrator. Typed legacy token still shows to BM through `placements.confirm` (D-79). |
| `maps.view` | CFO | Doc 03 "-" for CFO. |
| `placements.create` | OPS_EXEC | Doc 03 "-" for Ops executive; M04 gives creation to Marketing and Branch Manager, Ops allocates and confirms. |
| `placements.fail` | OPS_EXEC | Doc 03 "-" for Ops executive. |
| `quotes.approve_variance` | RM | Doc 03 "-" for RM (approvers: Director, CMO, VP, GM). No flow uses the code (G9). |
| `scores.view` | CFO | Doc 03 "-" for CFO; D-57 never granted CFO. |
| `tasks.view` | CFO | Doc 03 "-" for CFO. |
| `vendors.view` | CFO | Doc 03 "-" for CFO. |

Removed in a second one-time batch (`2026-12-permission-reconciliation-2-g10`): `wa.report` from ADMIN. It was kept only because the message log was guarded by `wa.report`; the log routes are now `comms.cost` (see G10).

Kept although a literal reading could remove it: `integration.view` for VP (D-69, ADR-009; doc 03 now shows VP as R).

## 5. A / S / Config cells

| Code | Role | Doc cell | Seeded | Reason |
|---|---|---|---|---|
| `org.manage` | MD | A | yes | Approval cell, granted (G1, D-91, D-92): the MD holds the code to propose; direct writes are refused (403 `APPROVAL_REQUIRED`), the change is sent as a `ORG_STRUCTURE` change request and applied after the administrator or the other of MD / Director approves (never the requester). |
| `org.manage` | DIRECTOR | A | yes | Approval cell, granted (G1, D-91, D-92): the DIRECTOR holds the code to propose; direct writes are refused (403 `APPROVAL_REQUIRED`), the change is sent as a `ORG_STRUCTURE` change request and applied after the administrator or the other of MD / Director approves (never the requester). |
| `org.levels` | MD | A | yes | Approval cell, granted (G1, D-91, D-92): the MD holds the code to propose; direct writes are refused (403 `APPROVAL_REQUIRED`), the change is sent as a `ORG_LEVELS` change request and applied after the administrator or the other of MD / Director approves (never the requester). |
| `org.levels` | DIRECTOR | A | yes | Approval cell, granted (G1, D-91, D-92): the DIRECTOR holds the code to propose; direct writes are refused (403 `APPROVAL_REQUIRED`), the change is sent as a `ORG_LEVELS` change request and applied after the administrator or the other of MD / Director approves (never the requester). |
| `employees.manage` | MD | A | yes | Approval cell, granted (G1, D-91, D-92): the MD holds the code to propose; direct writes are refused (403 `APPROVAL_REQUIRED`), the change is sent as a `EMPLOYEES` change request and applied after the administrator or the other of MD / Director approves (never the requester). |
| `employees.manage` | DIRECTOR | A | yes | Approval cell, granted (G1, D-91, D-92): the DIRECTOR holds the code to propose; direct writes are refused (403 `APPROVAL_REQUIRED`), the change is sent as a `EMPLOYEES` change request and applied after the administrator or the other of MD / Director approves (never the requester). |
| `employees.manage` | CMO | S | yes | Granted (G5, D-91): the CMO / CFO may correct only their own record (name, mobile, email, language); create, deactivate, branches and any other field are 403. Enforced in EmployeesService and DelegationsService. |
| `employees.manage` | CFO | S | yes | Granted (G5, D-91): the CMO / CFO may correct only their own record (name, mobile, email, language); create, deactivate, branches and any other field are 403. Enforced in EmployeesService and DelegationsService. |
| `employees.manage` | BRANCH_MANAGER | S (branch) | yes | Branch-limited by the Branch Manager data scope (BRANCH). |
| `masters.manage` | BRANCH_MANAGER | S (branch) | yes | Branch-limited by the Branch Manager data scope (BRANCH). |
| `clients.manage` | MKT_EXEC | S (own clients) | yes | Granted: M02 US-M02-06; the Client scope rule (account owner) limits a Marketing executive (TEAM) to own and team clients. |
| `access.roles` | MD | A | yes | Approval cell, granted (G1, D-91): the MD holds the code to propose; direct writes are refused by the permissions guard, the change is sent as a change request (POST /change-requests) and applied after the administrator or the other of MD / Director approves (access.approvals, never the requester). |
| `access.roles` | DIRECTOR | A | yes | Approval cell, granted (G1, D-91): the DIRECTOR holds the code to propose; direct writes are refused by the permissions guard, the change is sent as a change request (POST /change-requests) and applied after the administrator or the other of MD / Director approves (access.approvals, never the requester). |
| `access.roles` | ADMIN | A | yes | Approval cell, granted (D-97, doc 03 section 6): the administrator holds the code, but role changes (create, edit, deactivate, a user's roles, permissions) are sent as a change request and applied after an MD or Director approves (never the requester); the administrator's direct write answers 403 `APPROVAL_REQUIRED`, except while no MD or Director login has been created yet (D-103) (bootstrap exception, audited). |
| `access.field_groups` | ADMIN | A | yes | Approval cell, granted (D-97, doc 03 section 6): field-group changes are sent as a change request and applied after an MD or Director approves (never the requester); the administrator's direct write answers 403 `APPROVAL_REQUIRED`, except while no MD or Director login has been created yet (D-103) (bootstrap exception, audited). |
| `access.field_groups` | MD | A | yes | Approval cell, granted (G1, D-91): the MD holds the code to propose; direct writes are refused by the permissions guard, the change is sent as a change request (POST /change-requests) and applied after the administrator or the other of MD / Director approves (access.approvals, never the requester). |
| `access.field_groups` | DIRECTOR | A | yes | Approval cell, granted (G1, D-91): the DIRECTOR holds the code to propose; direct writes are refused by the permissions guard, the change is sent as a change request (POST /change-requests) and applied after the administrator or the other of MD / Director approves (access.approvals, never the requester). |
| `access.sessions` | BRANCH_MANAGER | S (branch) | yes | Branch-limited by the Branch Manager data scope (BRANCH). |
| `access.approvals` | MD | A | yes | Approval cell, held. Since G1 (D-91) it is the permission that decides change requests: the holder (administrator, MD, Director) may approve or reject the administrative change of another person. |
| `access.approvals` | DIRECTOR | A | yes | Approval cell, held. Since G1 (D-91) it is the permission that decides change requests: the holder (administrator, MD, Director) may approve or reject the administrative change of another person. |
| `config.manage` | MD | A | yes | Approval cell, granted (G1, D-91): the MD holds the code to propose; direct writes are refused by the permissions guard, the change is sent as a change request (POST /change-requests) and applied after the administrator or the other of MD / Director approves (access.approvals, never the requester). |
| `config.manage` | DIRECTOR | A | yes | Approval cell, granted (G1, D-91): the DIRECTOR holds the code to propose; direct writes are refused by the permissions guard, the change is sent as a change request (POST /change-requests) and applied after the administrator or the other of MD / Director approves (access.approvals, never the requester). |
| `config.ai` | MD | A | yes | Approval cell, granted (G1, D-91): the MD holds the code to propose; direct writes are refused by the permissions guard, the change is sent as a change request (POST /change-requests) and applied after the administrator or the other of MD / Director approves (access.approvals, never the requester). |
| `config.ai` | DIRECTOR | A | yes | Approval cell, granted (G1, D-91): the DIRECTOR holds the code to propose; direct writes are refused by the permissions guard, the change is sent as a change request (POST /change-requests) and applied after the administrator or the other of MD / Director approves (access.approvals, never the requester). |
| `import.run` | BRANCH_MANAGER | S (branch) | yes | Branch-limited by the Branch Manager data scope (BRANCH). |
| `export.run` | OPS_EXEC | S | yes | Own / team rows by the role data scope (OPS: BRANCH, MKT: TEAM); held since the first seed. |
| `export.run` | MKT_EXEC | S | yes | Own / team rows by the role data scope (OPS: BRANCH, MKT: TEAM); held since the first seed. |
| `export.run` | FIN_EXEC | S | yes | Own / team rows by the role data scope (OPS: BRANCH, MKT: TEAM); held since the first seed. |
| `enquiries.post` | MKT_EXEC | S | yes | Own / team rows by the role data scope (OPS: BRANCH, MKT: TEAM); held since the first seed. |
| `enquiries.rate_sent` | MKT_EXEC | S | yes | Own / team rows by the role data scope (OPS: BRANCH, MKT: TEAM); held since the first seed. |
| `enquiries.close` | MKT_EXEC | S (close); reopen A | yes | Own / team rows by the role data scope (OPS: BRANCH, MKT: TEAM); held since the first seed. |
| `enquiries.convert` | MKT_EXEC | S | yes | Own / team rows by the role data scope (OPS: BRANCH, MKT: TEAM); held since the first seed. |
| `enquiries.client_rate` | VP | Config | no | Config cell, closed by design (G3): client-rate visibility is the client_rate field group in the role editor (M12), not this code. Not granted. |
| `enquiries.client_rate` | GM | Config | no | Config cell, closed by design (G3): client-rate visibility is the client_rate field group in the role editor (M12), not this code. Not granted. |
| `enquiries.client_rate` | ZONAL_HEAD | Config | no | Config cell, closed by design (G3): client-rate visibility is the client_rate field group in the role editor (M12), not this code. Not granted. |
| `enquiries.client_rate` | RM | Config | no | Config cell, closed by design (G3): client-rate visibility is the client_rate field group in the role editor (M12), not this code. Not granted. |
| `placements.confirm` | MKT_EXEC | S (owner) | yes | Granted: M04 (Marketing owner may confirm / complete, Q-07); the Placement scope rule (owner) limits a Marketing executive (TEAM) to own and team placements. |
| `placements.fail` | MKT_EXEC | S | yes | Granted: M04 (Marketing owner may confirm / complete, Q-07); the Placement scope rule (owner) limits a Marketing executive (TEAM) to own and team placements. |
| `vendors.create` | ZONAL_HEAD | A | yes | Granted (G2, D-91): every vendor added by a Zonal Head or Regional Manager is created PENDING_APPROVAL and cannot be approved by its creator (SELF_APPROVAL_FORBIDDEN); another holder of vendors.approve in scope decides. |
| `vendors.create` | RM | A | yes | Granted (G2, D-91): every vendor added by a Zonal Head or Regional Manager is created PENDING_APPROVAL and cannot be approved by its creator (SELF_APPROVAL_FORBIDDEN); another holder of vendors.approve in scope decides. |
| `tasks.view` | OPS_EXEC | S | yes | Own / team rows by the role data scope (OPS: BRANCH, MKT: TEAM); held since the first seed. |
| `tasks.view` | MKT_EXEC | S | yes | Own / team rows by the role data scope (OPS: BRANCH, MKT: TEAM); held since the first seed. |
| `tasks.sla_report` | OPS_EXEC | S | yes | Granted (G4, D-91): GET /escalations/sla-report (US-M07-11) is own-only for a caller below company scope without tasks.reassign: only tasks assigned to or backed up by the caller. |
| `tasks.sla_report` | MKT_EXEC | S | yes | Granted (G4, D-91): GET /escalations/sla-report (US-M07-11) is own-only for a caller below company scope without tasks.reassign: only tasks assigned to or backed up by the caller. |
| `email.inbox` | OPS_EXEC | S | yes | Granted by D-47; mailbox permissions and data scope limit rows. |
| `email.inbox` | MKT_EXEC | S | yes | Granted by D-47; mailbox permissions and data scope limit rows. |
| `email.reply` | OPS_EXEC | S | yes | Granted by D-47; mailbox permissions and data scope limit rows. |
| `email.reply` | MKT_EXEC | S | yes | Granted by D-47; mailbox permissions and data scope limit rows. |
| `scores.view` | OPS_EXEC | S (own) | yes | Granted by D-57; data scope limits rows. |
| `scores.view` | MKT_EXEC | S (own+team) | yes | Granted by D-57; data scope limits rows. |
| `reports.export` | OPS_EXEC | S | yes | Granted by D-42; data scope limits rows. |
| `reports.export` | MKT_EXEC | S | yes | Granted by D-42; data scope limits rows. |
| `reports.export` | FIN_EXEC | S | yes | Granted by D-42; data scope limits rows. |
| `analytics.funnels` | MKT_EXEC | S | yes | Granted by D-42; data scope limits rows. |
| `analytics.config` | MD | A | yes | Approval cell, granted (G1, D-91): the MD holds the code to propose; direct writes are refused by the permissions guard, the change is sent as a change request (POST /change-requests) and applied after the administrator or the other of MD / Director approves (access.approvals, never the requester). |
| `analytics.config` | DIRECTOR | A | yes | Approval cell, granted (G1, D-91): the DIRECTOR holds the code to propose; direct writes are refused by the permissions guard, the change is sent as a change request (POST /change-requests) and applied after the administrator or the other of MD / Director approves (access.approvals, never the requester). |
| `audit.view` | BRANCH_MANAGER | S (record history) | no | The cell is the record history screen (audit.record_history), not the full audit log. audit.view stays with MD, Director, CFO, administrator. The BM holds audit.record_history (Y), whose endpoint (US-M14-06) is limited to records inside the BM branch scope (G6 closed). |
| `audit.record_history` | OPS_EXEC | S | no | Own-only cell. The history endpoint (US-M14-06) opens a record through its data scope (branch for Ops, team for Marketing), which is wider than own-only, so the code is not granted (G6, D-91). |
| `audit.record_history` | MKT_EXEC | S | no | Own-only cell. The history endpoint (US-M14-06) opens a record through its data scope (branch for Ops, team for Marketing), which is wider than own-only, so the code is not granted (G6, D-91). |
| `audit.record_history` | FIN_EXEC | S | no | Own-only cell. The history endpoint (US-M14-06) opens a record through its data scope (branch for Ops, team for Marketing), which is wider than own-only, so the code is not granted (G6, D-91). |

## 6. Gaps (status after the closing round, D-91)

- **G1 Approval of admin changes (MD / Director "A") - partly closed.** A generic change-request layer now exists (`approvals/change-requests`): an MD or Director sends the change with `POST /change-requests` (kind, payload, reason), the payload is validated as the direct route would validate it, stored as an `ApprovalRequest` (type `CHANGE_REQUEST`), the administrator or the other of MD / Director (holders of `access.approvals`, never the requester) approves or rejects in the approvals inbox (web, diff against the current state, reject reason mandatory), the payload is re-validated as the approver and applied through the normal service, and request, decision and application are audited. MD and Director now hold the code of every registered kind and the permissions guard refuses their direct writes (403 with `reason = APPROVAL_REQUIRED`, also for other write routes under the same code); they never count as platform administrator for the grant limits (they cannot propose or approve rights they do not hold). Registered kinds: `ROLE_PERMISSIONS` (`access.roles`), `ROLE_FIELD_GROUPS` (`access.field_groups`), `SETTING` (`config.manage`), `AI_SETTINGS` (`config.ai`), `FUNNEL_TARGETS` (`analytics.config`). **Closed by D-92:** kinds `ORG_STRUCTURE` (`org.manage`), `ORG_LEVELS` (`org.levels`) and `EMPLOYEES` (`employees.manage`) are registered and granted to MD and Director (propose only). **Closed by D-95 (dead ends):** kinds `ROLE_ADMIN` (role create, edit, deactivate, a user's roles), `ESCALATION_LADDER`, `TREND_ALERTS` and `SETTING_RESET` are registered, and the operations `POST /analytics/refresh`, `POST /admin/webhook-events/:id/replay` and `POST /admin/queues/session` carry `@OperationalAction()` and run directly for the holder. See section 6a. Adding a kind is one class plus one line in `approvals.module.ts`, then the grant. The direction "administrator requests, MD approves" (doc 03 section 6) is enforced for what the administrator sends as a change request (only MD / Director decide it, D-92). **Closed by D-97:** the matrix cells of the administrator for `access.roles` and `access.field_groups` are now "A", the administrator's direct writes under those two codes answer 403 `APPROVAL_REQUIRED` (`AdminApprovalGuard`) and go through `ROLE_ADMIN`, `ROLE_PERMISSIONS` or `ROLE_FIELD_GROUPS` requests that an MD or Director decides, applied within the administrator's grant limits; while no MD or Director login has been created yet (D-103) the administrator writes directly and the audit says so. Every other administrator write stays direct. The Management app lists change requests in its approvals queue and decides them there too (an unknown kind shows a generic view).
- **G2 Zonal Head / RM vendor add "A" - closed.** Every vendor they add is created `PENDING_APPROVAL`; the creator cannot approve it (`SELF_APPROVAL_FORBIDDEN`, and it is not in their own inbox); another holder of `vendors.approve` in scope decides. A scope with several branches must name the onboarding branch (`ONBOARDING_BRANCH_REQUIRED`), otherwise nobody in scope could see the vendor. `vendors.create` granted to ZONAL_HEAD and RM.
- **G3 Client-rate visibility "Config" (VP, GM, Zonal Head, RM) - closed by design.** Visibility of the client rate is the `client_rate` field group per role (M12, doc 03 section 5), edited in the role editor, enforced by `maskConfidential` / `effectiveFieldGroups` on the server. The code `enquiries.client_rate` is a catalogue entry that no route checks and that is not granted to the Config cells.
- **G4 `tasks.sla_report` - closed.** `GET /escalations/sla-report` (US-M07-11): fired non-manual ladder levels per branch and level in a period, average delay (paused time excluded), latest breaches with links to the requirement. Own-only (Ops, Marketing "S") = a caller below company scope without `tasks.reassign` sees only tasks assigned to or backed up by them. Granted to OPS_EXEC and MKT_EXEC. Web screen `/reports/sla` and the Excel export `GET /reports/sla/export` (acceptance criterion 4) are built (D-92).
- **G5 `employees.manage` own record (CMO, CFO) - closed.** Granted; CMO / CFO may change only name, mobile, email and language of their own record (`EmployeesService.update`), everything else (other people, scope, reporting line, create, deactivate, branches, delegations of others) answers 403. The web screens stay read-only for them (the form is not offered). A user who also holds the administrator or Branch Manager role is not limited.
- **G6 `audit.record_history` - closed.** `GET /audit/records/:entity/:id` (Vendor, Client, Enquiry, Placement, Quote, Task) is guarded by the code and by the caller's access to the record (the same scope rules as its detail route, 404 outside; a quote is judged by its enquiry or placement). Values are masked per the caller's field groups exactly like the audit log (`present`). Web: "History" button and drawer on the vendor, enquiry, placement and client (drawer) screens. Own-only cells (OPS, MKT, FIN) are not granted: access is by record scope, which is wider than own. The Management app shows the timeline on task detail, its only record detail screen.
- **G7 `clients.manage` Marketing "S" - closed.** An own / team-scoped creator is forced to be the account owner; an editor may take a client over but never hand it to someone else (403); other people's clients are 404.
- **G8 Unused codes - status.** Wired: `quotes.approve_variance` (G9), `supply.edit_recipients`, `tasks.escalate`, `tasks.pause`, `tasks.sla_report`, `audit.record_history`, `access.approvals` (decides change requests). Left unused on purpose: `comms.preferences` (partners use the same routes with no code), `enquiries.client_rate` (G3). Still unused because the feature behind them is another story, checked again 2026-12-07: `wa.report` (US-M17-10 response report: no endpoint, no screen), `quotes.adoption` (US-M13-13 app adoption report: no endpoint, no screen; the cost half of that story exists as the message cost page), `config.flags` (US-M16-10 flag list and change-request log: no endpoint, no screen; flags are plain settings under `config.manage`). `announce.read` needs no screen or check: reading is open to every signed-in user (list, read receipt and attachment routes are authenticated) and the header icon and drawer exist.
- **G9 Variance approval (`quotes.approve_variance`) - closed.** The costlier-selection approval (D-89) is decided only by holders of the code, strictly above the requester; covered by `approval-workflows.e2e-spec.ts` (a branch manager without the code is not eligible).
- **G10 Message log guard (closed)**: `GET /messages`, `/messages/cost-summary` and `/messages/:id` are guarded by `comms.cost` (doc 03: "Messaging log and cost dashboard"; `wa.report` is the response report). Holders of `comms.cost`: MD, Director, CMO, CFO, VP, administrator. GM, Zonal Head, RM and Branch Manager held `wa.report` only, so they no longer reach the delivery log or cost summary (doc 03 "-"); the web menu follows. `POST /messages/:id/retry` stays `wa.reply`.

### 6a. Routes under the change-approval codes (D-95)

The `PermissionsGuard` refuses a non-GET route guarded by a `CHANGE_APPROVAL_CODES` permission for an MD / Director (403 `APPROVAL_REQUIRED`). So that no refusal is a dead end, every such route is classified by one principle: it **changes stored configuration or access** and names a change-request kind (`@CoveredByChangeKind`), or it **runs an operation** and is exempt (`@OperationalAction`, a route decorator, never a path list in the guard). The unit test `approval-coverage.spec.ts` enumerates the routes from the controllers' metadata and fails for a route that has neither, for a kind that does not exist, or for a kind whose permission is not one of the route's.

| Permission | Routes | Classification |
|---|---|---|
| `access.roles` | `POST /roles`, `PATCH /roles/:id`, `DELETE /roles/:id`, `PUT /users/:userId/roles` | kind `ROLE_ADMIN` (operations `ROLE_CREATE`, `ROLE_UPDATE`, `ROLE_DEACTIVATE`, `USER_ROLES`) |
| `access.roles` | `PUT /roles/:id/permissions` | kind `ROLE_PERMISSIONS` |
| `access.field_groups` | `PUT /roles/:id/field-groups` | kind `ROLE_FIELD_GROUPS` |
| `config.manage` | `PATCH /settings/:key` | kind `SETTING` |
| `config.manage` | `DELETE /settings/:key` | kind `SETTING_RESET` |
| `config.manage` | `PUT /escalation-ladder` | kind `ESCALATION_LADDER` |
| `config.manage` | `POST /admin/queues/session` | operational (opens the queue monitor session) |
| `config.manage` | `POST /admin/webhook-events/:id/replay` | operational (re-runs a stored event) |
| `config.ai` | `PUT /ai/settings` | kind `AI_SETTINGS` |
| `analytics.config` | `PUT /analytics/targets` | kind `FUNNEL_TARGETS` |
| `analytics.config` | `PUT /analytics/trend-alerts/config` | kind `TREND_ALERTS` |
| `analytics.config` | `POST /analytics/refresh` | operational (refreshes the analytics views) |
| `org.manage`, `org.levels`, `employees.manage` | the 18 write routes of the org controller | kinds `ORG_STRUCTURE`, `ORG_LEVELS`, `EMPLOYEES` (D-92) |

Web: the role, user-role, ladder and trend-alert forms use the same `orgWrite` helper as the org forms ("Send for approval" for MD / Director, and for the administrator on the role and field-group forms; `GET /me` `changeApproval` says for which permission codes, D-97); the settings screen sends an override removal as `SETTING_RESET`. The Management app approvals queue labels the new kinds and operations in English and Hindi. Delegations (`/employees/:id/delegations`) are `@Authenticated` routes with the rule in the service and are not under these codes.

### 6b. Change-request inbox and stuck claims (D-97 round)

- **Inbox size.** `GET /approvals/pending?type=CHANGE_REQUEST` counts and pages in the database, so any number of pending change requests is reachable. The mixed list merges several sources and reads the newest 100 of each; `meta.truncated` (with `meta.limit`) is true when any source had more, and the web and Management app say "Showing the newest N".
- **Stuck claim.** A failure between applying a change and recording `appliedAt` leaves the request claimed. `POST /approvals/:id/release-claim` (`access.approvals`: administrator, MD, Director; reason mandatory; audited) releases a change request that is claimed for more than 10 minutes with no `appliedAt` mark (409 `CLAIM_NOT_STUCK` otherwise); never automatic. The inbox row says "stuck since" and the button explains that the change may already have been applied and the record history must be checked first.
- **Licence lock (D-96).** The settings write refuses turning on a switch of a phase that is not enabled (`LICENSED_PHASES`), on every route and change kind.

## 7. Widened access (review before UAT)

- Administrator: role and field-group changes now need an MD / Director decision (D-97, no grant change); `wa.inbox` (WhatsApp conversations), `blacklist.view`, `quotes.adoption`, `audit.record_history` (no route yet).
- Marketing executive: `vendors.view`, `vendors.create`, `clients.manage`, `blacklist.request` / `blacklist.view`, `wa.inbox` / `wa.reply`, `placements.allocate` / `confirm` / `fail`, `quotes.assist` / `late`, all limited by TEAM scope where the model has an owner rule.
- CFO and Finance executive: `quotes.view_all` (vendor quote grid), Finance `enquiries.client_rate` (no effect). CFO loses operational reads.
- Quote entry and approval: `quotes.late` (RM, BM, Ops, Marketing), `quotes.assist` and `quotes.select` (Zonal Head, RM); `blacklist.approve` (MD, Director, CMO, VP, GM).
- Task actions: `tasks.ack` (GM, Zonal Head, RM); `tasks.escalate` (MD, Director, CMO, VP, GM, Zonal Head, RM, BM, Ops, Marketing) and `tasks.pause` (Zonal Head, RM, BM, Ops, Marketing) now gate manual escalation and pause / resume.
- G-round grants (D-91): `vendors.create` to Zonal Head and RM (pending approval by someone else); `employees.manage` to CMO and CFO (own record only); `tasks.sla_report` to Ops and Marketing (own tasks only); `access.roles`, `access.field_groups`, `config.manage`, `config.ai`, `analytics.config` to MD and Director (propose only, applied after approval); `access.approvals` now decides change requests.
- Narrowed: BM loses `enquiries.create`, `blacklist.approve`, `access.approvals`; Ops loses `placements.create` / `placements.fail`; RM loses `quotes.approve_variance`; MD, CMO, CFO, GM, Zonal Head, RM, BM lose `integration.view`; CFO loses six operational reads.

## 8. Doc 03 changes

- `integration.view`: VP set to R (D-69 and ADR-009 gave VP read-only access to the integration monitor; doc 03 was not updated).

## 9. E2E tests changed (only where the new grant is the decided-correct one)

- Placement create / post / cancel / fail / recipient removal now use the Branch Manager session instead of the Ops executive (`quotes`, `blacklist`, `requirements`, `tasks`): doc 03 gives `placements.create` and `placements.fail` to Marketing and Branch Manager, not to Ops.
- `blacklist`: the Branch Manager no longer approves or reinstates, so its own-request cases now expect 403 `FORBIDDEN` (no `blacklist.approve`) instead of `SELF_APPROVAL_FORBIDDEN`; the reinstatement "nothing requested" check uses the Zonal Head; the RM now holds `blacklist.request`, so a request outside its scope is 404, not 403. Self-approval by an approver remains covered in the service and the domain spec.
- `quotes`: Ops holds `quotes.late` (doc 03 Y), so an assisted quote after a REJECT-policy deadline is accepted.
- `requirements`: the Pune Branch Manager in the owner-only enquiry test gets a custom role with `enquiries.create`, because the Branch Manager no longer holds it; the test is about owner-only scope.
- `whatsapp`: the administrator holds `wa.inbox` (conversation list 200, number unmasked). The "report-only role sees a masked number" case has no system role to run on any more, so it is not asserted in e2e.
