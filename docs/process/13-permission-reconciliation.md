# 13 - Permission reconciliation (doc 03 vs seeded grants)

Internal engineering note. Date: 2026-12-05. Scope: the system roles' seeded grants against `docs/product/03-roles-permissions.md` section 4.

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
| `audit.record_history` | MD, DIRECTOR, CMO, CFO, VP, GM, ZONAL_HEAD, RM, BRANCH_MANAGER, ADMIN | New catalogue code (doc 03 row, doc 06 s3.1; it was in no code or seed). Y cells granted. The per-record history endpoint (US-M14-06) is not built, so the grant has no effect yet (gap G6). Own-only cells (OPS, MKT, FIN) are not granted. |
| `blacklist.approve` | MD, DIRECTOR, CMO, VP, GM | Doc 03 Y. D-32: approver is any user at or above the rule rank who is not the requester, enforced by rank in `approval.ts`; the permission is the entry gate (M11 US-02). |
| `blacklist.request` | CMO, ZONAL_HEAD, RM, MKT_EXEC | Doc 03 Y; D-32: "any user holding `blacklist.request`" raises requests. |
| `blacklist.view` | MKT_EXEC, ADMIN | Doc 03 Y (Marketing R, administrator Y). Register read. Widens the administrator to the blacklist register. |
| `clients.manage` | MKT_EXEC | M02 US-M02-06 (Marketing executive adds and updates clients); the Client scope rule (account owner) limits TEAM scope to own and team clients. Create does not force the account owner to be the caller (gap G7). |
| `comms.preferences` | MD, DIRECTOR, CMO, CFO, VP, GM, ZONAL_HEAD, RM, BRANCH_MANAGER, OPS_EXEC, MKT_EXEC, FIN_EXEC | Doc 03 Y for every staff role. The preference routes need only a login (no code is checked), so this is catalogue alignment, no behaviour change. |
| `enquiries.client_rate` | MD, DIRECTOR, CFO, FIN_EXEC | Doc 03 Y. No route checks this code (client rate is gated by the `client_rate` field group), so no behaviour change. Finance executive still lacks the field group (field groups are outside this reconciliation). |
| `enquiries.close` | DIRECTOR | Doc 03 Y for the Director. |
| `placements.allocate` | ZONAL_HEAD, RM, MKT_EXEC | Doc 03 Y (Zonal Head, RM, Marketing). Marketing is limited to own and team placements by the Placement owner rule (TEAM scope). |
| `placements.confirm` | ZONAL_HEAD, RM, MKT_EXEC | Doc 03 Y (Zonal Head, RM); Marketing "S (owner)" granted per M04 (Marketing owner marks completed, Q-07), limited by the owner scope rule. |
| `placements.create` | CMO | Doc 03 Y for the CMO. |
| `placements.fail` | DIRECTOR, CMO, ZONAL_HEAD, RM, MKT_EXEC | Doc 03 Y (Director, CMO, Zonal Head, RM); Marketing "S" granted, limited by the owner scope rule. Owner-only write rule of D-30 still applies. |
| `placements.own_fleet` | ZONAL_HEAD, RM | Doc 03 Y for Zonal Head and RM. |
| `quotes.adoption` | MD, DIRECTOR, CMO, VP, GM, ZONAL_HEAD, RM, BRANCH_MANAGER, ADMIN | Doc 03 Y. No route checks this code yet (G8); the adoption view is not built behind it. Widens the administrator to a read-only metric. |
| `quotes.approve_variance` | DIRECTOR, CMO, VP, GM | Doc 03 Y. No approval flow exists for costlier-vendor selection (G9); variance approval is off by default (Q-06). No behaviour change. |
| `quotes.assist` | ZONAL_HEAD, RM, MKT_EXEC | Doc 03 Y; R-27 cross-branch assisted quotes (D-30). |
| `quotes.late` | RM, BRANCH_MANAGER, OPS_EXEC, MKT_EXEC | Doc 03 Y. Lets the holder enter a quote the late-quote policy would refuse (`canOverrideLate`); widens quote entry for RM, BM, Ops and Marketing. |
| `quotes.select` | ZONAL_HEAD, RM | Doc 03 Y for Zonal Head and RM. |
| `quotes.view_all` | CFO, VP, GM, ZONAL_HEAD, RM, FIN_EXEC | Doc 03 Y (VP, GM, Zonal Head, RM) and R for CFO and Finance executive. Vendor quotes are shown to them; client rates stay behind the field group, vendor rates behind `rates.view` (both already held). |
| `supply.edit_recipients` | CMO, BRANCH_MANAGER, MKT_EXEC | Doc 03 Y. No route checks this code (recipients are edited under `enquiries.post` / `placements.create`), so no behaviour change (G8). |
| `tasks.ack` | GM, ZONAL_HEAD, RM | Doc 03 Y for GM, Zonal Head, RM. D-33: acknowledge, pause, resume and manual escalate all use `tasks.ack`, so these roles can now act on tasks. |
| `tasks.escalate` | MD, DIRECTOR, CMO, VP, GM, ZONAL_HEAD, RM, BRANCH_MANAGER, OPS_EXEC, MKT_EXEC | Doc 03 Y. Unused by the API (D-33 uses `tasks.ack`); no behaviour change (G8). |
| `tasks.pause` | ZONAL_HEAD, RM, BRANCH_MANAGER, OPS_EXEC, MKT_EXEC | Doc 03 Y. Unused by the API (D-33); no behaviour change (G8). |
| `tasks.sla_report` | MD, DIRECTOR, CMO, VP, GM, ZONAL_HEAD, RM, BRANCH_MANAGER | Doc 03 Y. No route checks this code (G8); no behaviour change. |
| `vendors.create` | MKT_EXEC | Doc 03 Y (pending) for Marketing; same pending-approval flow as Ops (D-32 approvals list). |
| `vendors.manage` | ZONAL_HEAD, RM | Doc 03 Y for Zonal Head and RM (edit vendor, route mapping). |
| `vendors.view` | MKT_EXEC | Doc 03 Y for Marketing: vendor master list, scoped by the Vendor scope rule (branch). |
| `wa.inbox` | MD, DIRECTOR, CMO, VP, GM, ZONAL_HEAD, RM, MKT_EXEC, ADMIN | Doc 03 Y. Conversations are branch-scoped (WaConversation rule). Widens the administrator to WhatsApp conversations with brokers. |
| `wa.reply` | CMO, ZONAL_HEAD, RM, MKT_EXEC | Doc 03 Y (CMO, Zonal Head, RM, Marketing). |
| `wa.report` | DIRECTOR, CMO, VP, GM, ZONAL_HEAD, RM | Doc 03 Y (Director, CMO, VP, GM, Zonal Head, RM): the WhatsApp response report. No route checks it (G8); since G10 the delivery log is `comms.cost`. |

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
| `org.manage` | MD | A | no | Approval cell: no approval flow exists for this admin change via this permission (gap G1). Not granted; the System administrator makes the change. |
| `org.manage` | DIRECTOR | A | no | Approval cell: no approval flow exists for this admin change via this permission (gap G1). Not granted; the System administrator makes the change. |
| `org.levels` | MD | A | no | Approval cell: no approval flow exists for this admin change via this permission (gap G1). Not granted; the System administrator makes the change. |
| `org.levels` | DIRECTOR | A | no | Approval cell: no approval flow exists for this admin change via this permission (gap G1). Not granted; the System administrator makes the change. |
| `employees.manage` | MD | A | no | Approval cell: no approval flow exists for this admin change via this permission (gap G1). Not granted; the System administrator makes the change. |
| `employees.manage` | DIRECTOR | A | no | Approval cell: no approval flow exists for this admin change via this permission (gap G1). Not granted; the System administrator makes the change. |
| `employees.manage` | CMO | S | no | Own-scope cell; employees.manage has no own-record rule (gap G5). Not granted. |
| `employees.manage` | CFO | S | no | Own-scope cell; employees.manage has no own-record rule (gap G5). Not granted. |
| `employees.manage` | BRANCH_MANAGER | S (branch) | yes | Branch-limited by the Branch Manager data scope (BRANCH). |
| `masters.manage` | BRANCH_MANAGER | S (branch) | yes | Branch-limited by the Branch Manager data scope (BRANCH). |
| `clients.manage` | MKT_EXEC | S (own clients) | yes | Granted: M02 US-M02-06; the Client scope rule (account owner) limits a Marketing executive (TEAM) to own and team clients. |
| `access.roles` | MD | A | no | Approval cell: no approval flow exists for this admin change via this permission (gap G1). Not granted; the System administrator makes the change. |
| `access.roles` | DIRECTOR | A | no | Approval cell: no approval flow exists for this admin change via this permission (gap G1). Not granted; the System administrator makes the change. |
| `access.field_groups` | MD | A | no | Approval cell: no approval flow exists for this admin change via this permission (gap G1). Not granted; the System administrator makes the change. |
| `access.field_groups` | DIRECTOR | A | no | Approval cell: no approval flow exists for this admin change via this permission (gap G1). Not granted; the System administrator makes the change. |
| `access.sessions` | BRANCH_MANAGER | S (branch) | yes | Branch-limited by the Branch Manager data scope (BRANCH). |
| `access.approvals` | MD | A | yes | Approval cell held since an earlier sprint (read/config guard only); no approval flow exists for this action (gap G1). Left as is. |
| `access.approvals` | DIRECTOR | A | yes | Approval cell held since an earlier sprint (read/config guard only); no approval flow exists for this action (gap G1). Left as is. |
| `config.manage` | MD | A | no | Approval cell: no approval flow exists for this admin change via this permission (gap G1). Not granted; the System administrator makes the change. |
| `config.manage` | DIRECTOR | A | no | Approval cell: no approval flow exists for this admin change via this permission (gap G1). Not granted; the System administrator makes the change. |
| `config.ai` | MD | A | no | Approval cell: no approval flow exists for this admin change via this permission (gap G1). Not granted; the System administrator makes the change. |
| `config.ai` | DIRECTOR | A | no | Approval cell: no approval flow exists for this admin change via this permission (gap G1). Not granted; the System administrator makes the change. |
| `import.run` | BRANCH_MANAGER | S (branch) | yes | Branch-limited by the Branch Manager data scope (BRANCH). |
| `export.run` | OPS_EXEC | S | yes | Own / team rows by the role data scope (OPS: BRANCH, MKT: TEAM); held since the first seed. |
| `export.run` | MKT_EXEC | S | yes | Own / team rows by the role data scope (OPS: BRANCH, MKT: TEAM); held since the first seed. |
| `export.run` | FIN_EXEC | S | yes | Own / team rows by the role data scope (OPS: BRANCH, MKT: TEAM); held since the first seed. |
| `enquiries.post` | MKT_EXEC | S | yes | Own / team rows by the role data scope (OPS: BRANCH, MKT: TEAM); held since the first seed. |
| `enquiries.rate_sent` | MKT_EXEC | S | yes | Own / team rows by the role data scope (OPS: BRANCH, MKT: TEAM); held since the first seed. |
| `enquiries.close` | MKT_EXEC | S (close); reopen A | yes | Own / team rows by the role data scope (OPS: BRANCH, MKT: TEAM); held since the first seed. |
| `enquiries.convert` | MKT_EXEC | S | yes | Own / team rows by the role data scope (OPS: BRANCH, MKT: TEAM); held since the first seed. |
| `enquiries.client_rate` | VP | Config | no | Configurable per deployment (gap G3: client-rate visibility is the client_rate field group, not this code). Not granted by default. |
| `enquiries.client_rate` | GM | Config | no | Configurable per deployment (gap G3: client-rate visibility is the client_rate field group, not this code). Not granted by default. |
| `enquiries.client_rate` | ZONAL_HEAD | Config | no | Configurable per deployment (gap G3: client-rate visibility is the client_rate field group, not this code). Not granted by default. |
| `enquiries.client_rate` | RM | Config | no | Configurable per deployment (gap G3: client-rate visibility is the client_rate field group, not this code). Not granted by default. |
| `placements.confirm` | MKT_EXEC | S (owner) | yes | Granted: M04 (Marketing owner may confirm / complete, Q-07); the Placement scope rule (owner) limits a Marketing executive (TEAM) to own and team placements. |
| `placements.fail` | MKT_EXEC | S | yes | Granted: M04 (Marketing owner may confirm / complete, Q-07); the Placement scope rule (owner) limits a Marketing executive (TEAM) to own and team placements. |
| `vendors.create` | ZONAL_HEAD | A | no | Approval cell: no flow for a Zonal Head or Regional Manager vendor add to be approved by someone else (gap G2). Not granted. |
| `vendors.create` | RM | A | no | Approval cell: no flow for a Zonal Head or Regional Manager vendor add to be approved by someone else (gap G2). Not granted. |
| `tasks.view` | OPS_EXEC | S | yes | Own / team rows by the role data scope (OPS: BRANCH, MKT: TEAM); held since the first seed. |
| `tasks.view` | MKT_EXEC | S | yes | Own / team rows by the role data scope (OPS: BRANCH, MKT: TEAM); held since the first seed. |
| `tasks.sla_report` | OPS_EXEC | S | no | Own-only cell; the code is not used by any route yet (gap G4), so own scoping cannot be checked. Not granted. |
| `tasks.sla_report` | MKT_EXEC | S | no | Own-only cell; the code is not used by any route yet (gap G4), so own scoping cannot be checked. Not granted. |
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
| `analytics.config` | MD | A | no | Approval cell: no approval flow exists for this admin change via this permission (gap G1). Not granted; the System administrator makes the change. |
| `analytics.config` | DIRECTOR | A | no | Approval cell: no approval flow exists for this admin change via this permission (gap G1). Not granted; the System administrator makes the change. |
| `audit.view` | BRANCH_MANAGER | S (record history) | no | The cell is the record history screen (audit.record_history), not the full audit log. audit.view stays with MD, Director, CFO, administrator (gap G6). |
| `audit.record_history` | OPS_EXEC | S | no | Own-only cell; the record history endpoint (US-M14-06) is not built (gap G6). Not granted. |
| `audit.record_history` | MKT_EXEC | S | no | Own-only cell; the record history endpoint (US-M14-06) is not built (gap G6). Not granted. |
| `audit.record_history` | FIN_EXEC | S | no | Own-only cell; the record history endpoint (US-M14-06) is not built (gap G6). Not granted. |

## 6. Gaps (not implemented, recorded, not granted unless noted)

- **G1 Approval of admin changes (MD / Director "A")**: `org.manage`, `org.levels`, `employees.manage`, `access.roles`, `access.field_groups`, `config.manage`, `config.ai`, `analytics.config`. No flow lets MD or Director request a change that the administrator or another approver confirms through these codes. Doc 03 s6 lists "Role and field group changes: ADM requests, MD or Director approves". MD and Director are not granted these codes. `access.approvals` for MD and Director is held but unused.
- **G2 Zonal Head / RM vendor add "A"**: no approval path exists for their own adds (`vendors.create` pending approval is implemented for Ops, Marketing, BM).
- **G3 Client-rate visibility "Config" (VP, GM, Zonal Head, RM)**: handled by the `client_rate` field group in the role editor; the code `enquiries.client_rate` is checked nowhere.
- **G4 `tasks.sla_report` own-only (Ops, Marketing)**: no route checks the code.
- **G5 `employees.manage` own scope (CMO, CFO)**: no own-record rule for employees.
- **G6 `audit.record_history` / BM "S (record history)"**: US-M14-06 (per-record history timeline) is not built; `audit.view` is a whole-log permission and is not granted to BM.
- **G7 `clients.manage` create does not force the account owner to be the caller**; update and list are scoped by owner.
- **G8 Unused codes** (no route or guard): `access.approvals`, `audit.record_history`, `comms.preferences`, `config.flags`, `enquiries.client_rate`, `quotes.adoption`, `quotes.approve_variance`, `supply.edit_recipients`, `tasks.escalate`, `tasks.pause` (D-33), `tasks.sla_report`, `announce.read`. Their grants have no effect until a route checks them.
- **G10 Message log guard (closed)**: `GET /messages`, `/messages/cost-summary` and `/messages/:id` are guarded by `comms.cost` (doc 03: "Messaging log and cost dashboard"; `wa.report` is the response report). Holders of `comms.cost`: MD, Director, CMO, CFO, VP, administrator. GM, Zonal Head, RM and Branch Manager held `wa.report` only, so they no longer reach the delivery log or cost summary (doc 03 "-"); the web menu follows. `POST /messages/:id/retry` stays `wa.reply`. `wa.report` is now unused by any route (G8).
- **G9 Variance approval (`quotes.approve_variance`)**: no approval flow for costlier-vendor selection (off by default, Q-06).

## 7. Widened access (review before UAT)

- Administrator: `wa.inbox` (WhatsApp conversations), `blacklist.view`, `quotes.adoption`, `audit.record_history` (no route yet).
- Marketing executive: `vendors.view`, `vendors.create`, `clients.manage`, `blacklist.request` / `blacklist.view`, `wa.inbox` / `wa.reply`, `placements.allocate` / `confirm` / `fail`, `quotes.assist` / `late`, all limited by TEAM scope where the model has an owner rule.
- CFO and Finance executive: `quotes.view_all` (vendor quote grid), Finance `enquiries.client_rate` (no effect). CFO loses operational reads.
- Quote entry and approval: `quotes.late` (RM, BM, Ops, Marketing), `quotes.assist` and `quotes.select` (Zonal Head, RM); `blacklist.approve` (MD, Director, CMO, VP, GM).
- Task actions: `tasks.ack` (GM, Zonal Head, RM).
- Narrowed: BM loses `enquiries.create`, `blacklist.approve`, `access.approvals`; Ops loses `placements.create` / `placements.fail`; RM loses `quotes.approve_variance`; MD, CMO, CFO, GM, Zonal Head, RM, BM lose `integration.view`; CFO loses six operational reads.

## 8. Doc 03 changes

- `integration.view`: VP set to R (D-69 and ADR-009 gave VP read-only access to the integration monitor; doc 03 was not updated).

## 9. E2E tests changed (only where the new grant is the decided-correct one)

- Placement create / post / cancel / fail / recipient removal now use the Branch Manager session instead of the Ops executive (`quotes`, `blacklist`, `requirements`, `tasks`): doc 03 gives `placements.create` and `placements.fail` to Marketing and Branch Manager, not to Ops.
- `blacklist`: the Branch Manager no longer approves or reinstates, so its own-request cases now expect 403 `FORBIDDEN` (no `blacklist.approve`) instead of `SELF_APPROVAL_FORBIDDEN`; the reinstatement "nothing requested" check uses the Zonal Head; the RM now holds `blacklist.request`, so a request outside its scope is 404, not 403. Self-approval by an approver remains covered in the service and the domain spec.
- `quotes`: Ops holds `quotes.late` (doc 03 Y), so an assisted quote after a REJECT-policy deadline is accepted.
- `requirements`: the Pune Branch Manager in the owner-only enquiry test gets a custom role with `enquiries.create`, because the Branch Manager no longer holds it; the test is about owner-only scope.
- `whatsapp`: the administrator holds `wa.inbox` (conversation list 200, number unmasked). The "report-only role sees a masked number" case has no system role to run on any more, so it is not asserted in e2e.
