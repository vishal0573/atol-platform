# Module scripts M09 to M16

Same columns and rules as [module-scripts-m01-m08.md](module-scripts-m01-m08.md). Full steps are in `docs/process/uat/uat-Mxx-*.md`. Items that depend on ATOL providing something (see README section 7) are marked **Blocked-possible**.

## M09 Rate history and intelligence

| ID        | Story                                | Pri | Role and app    | Precondition            | Steps                                                       | Expected result                                                                    | Pass / Fail | Defect ID |
| --------- | ------------------------------------ | --- | --------------- | ----------------------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------- | ----------- | --------- |
| UAT-M9-01 | US-M09-01, US-M09-02, US-M09-03, US-M09-05 | P1 | Marketing, web | Route with history  | 1) Open the quote grid.                                      | Last, month-to-date, 1/3/6/12-month averages, variance band and sample size show.  |             |           |
| UAT-M9-02 | US-M09-03                            | P1  | Marketing, web  | Route with no history   | 1) Open the quote grid.                                      | A clear empty state. No zero values.                                               |             |           |
| UAT-M9-03 | US-M09-04, US-M09-06                 | P1  | Operations, web | Completed placement     | 1) Complete a placement. 2) Reopen the benchmarks.           | New rate is included. Failed placements and own-fleet rates are not.               |             |           |
| UAT-M9-04 | US-M09-07, US-M09-08                 | P2  | Marketing, web  | Seeded months           | 1) Open seasonal and regional analysis.                       | Charts match the seeded months.                                                    |             |           |
| UAT-M9-05 | US-M09-09, US-M09-10, US-M09-11      | P2  | Manager, web    | History loaded          | 1) Open exceptions. 2) Compare brokers.                       | Rates far above normal are flagged. Brokers are compared above and below average.  |             |           |

## M10 Performance scorecards

| ID         | Story                           | Pri | Role and app             | Precondition        | Steps                                         | Expected result                                                   | Pass / Fail | Defect ID |
| ---------- | ------------------------------- | --- | ------------------------ | ------------------- | --------------------------------------------- | ----------------------------------------------------------------- | ----------- | --------- |
| UAT-M10-01 | US-M10-02, US-M10-05            | P2  | MD, web                  | Seeded data         | 1) Open the branch league table.              | Ranks match the seeded data and respect data scope.               |             |           |
| UAT-M10-02 | US-M10-01, US-M10-04            | P2  | Branch Manager, web      | Seeded data         | 1) Open an employee scorecard.                | Acknowledge time, escalations and conversions show. Paused time is excluded. |   |           |
| UAT-M10-03 | US-M10-03, US-M10-10            | P2  | Operations, web          | Seeded data         | 1) Open a broker scorecard.                   | Quote speed and win rate show.                                    |             |           |
| UAT-M10-04 | US-M10-06                       | P1  | Branch Manager, web      | Inactive brokers    | 1) Open the inactive-broker list.             | Brokers with no quote for the set period are listed. Review actions may be not built yet. |  |           |
| UAT-M10-05 | US-M10-03, US-M21-05            | P2  | Broker, Partner app      | Trips this month    | 1) Open My score.                             | Own score and rank only. No other broker's rate.                  |             |           |

## M11 Blacklist and risk

| ID         | Story                           | Pri | Role and app             | Precondition        | Steps                                                       | Expected result                                          | Pass / Fail | Defect ID |
| ---------- | ------------------------------- | --- | ------------------------ | ------------------- | ----------------------------------------------------------- | -------------------------------------------------------- | ----------- | --------- |
| UAT-M11-01 | US-M11-01, US-M11-03            | P1  | Branch Manager, web      | A driver            | 1) Request a blacklist with reason and evidence.            | Request is pending approval.                             |             |           |
| UAT-M11-02 | US-M11-02, US-M11-04, US-M11-05 | P1  | Regional Manager, web    | Request pending     | 1) Approve. 2) Try to add the driver to an allocation.      | Blocked at every entry point, with the reason.           |             |           |
| UAT-M11-03 | US-M11-06, US-M11-08            | P1  | Branch Manager, Regional Manager | Active entry | 1) Request reinstatement. 2) Approve.                       | Needs approval. History is kept.                         |             |           |
| UAT-M11-04 | US-M11-04, US-M11-05            | P1  | Operations, web          | Blacklisted vehicle | 1) Allocate it on a placement line.                          | Blocked with the reason.                                 |             |           |
| UAT-M11-05 | US-M11-04, US-M11-07            | P2  | Regional Manager, web    | An owner            | 1) Blacklist the owner. 2) Suspend another vendor for 30 days. | All owner vehicles are excluded. Suspension ends on its date. |         |           |

## M12 Access control and confidential data

| ID         | Story                           | Pri | Role and app             | Precondition        | Steps                                                       | Expected result                                              | Pass / Fail | Defect ID |
| ---------- | ------------------------------- | --- | ------------------------ | ------------------- | ----------------------------------------------------------- | ------------------------------------------------------------ | ----------- | --------- |
| UAT-M12-01 | US-M12-03, US-M12-04, US-M12-05, US-M12-11 | P1 | Operations, web | Client rate on a record | 1) Open placement, quote grid and export.                  | No client rate or margin on screens, exports or dashboards.  |             |           |
| UAT-M12-02 | US-M12-02                       | P1  | Branch user, web         | Record of another branch | 1) Type its address.                                   | "Not found". Nothing is leaked.                              |             |           |
| UAT-M12-03 | US-M12-02                       | P1  | Zonal Head, web          | Zonal Head login    | 1) List records.                                            | Only the own zone shows.                                     |             |           |
| UAT-M12-04 | US-M12-09, US-M12-08            | P1  | Administrator, web       | A signed-in device  | 1) Log the device out. 2) Use the device.                   | Signed out on its next request. Partner login is on one device only. |     |           |
| UAT-M12-05 | US-M12-01, US-M12-06, US-M12-12 | P1  | Administrator, web       | A test user         | 1) Change the user's role.                                  | New permissions after the next refresh. Audit entry exists.  |             |           |
| UAT-M12-06 | US-M12-07                       | P2  | Any staff, web           | Test user           | 1) Enter 5 wrong passwords.                                 | Account locked for 15 minutes.                               |             |           |

## M13 Dashboards and reports

| ID         | Story                           | Pri | Role and app             | Precondition        | Steps                                                       | Expected result                                              | Pass / Fail | Defect ID |
| ---------- | ------------------------------- | --- | ------------------------ | ------------------- | ----------------------------------------------------------- | ------------------------------------------------------------ | ----------- | --------- |
| UAT-M13-01 | US-M13-01, US-M13-02            | P1  | CMO, web                 | Seeded counts       | 1) Open the enquiry funnel by branch.                       | Figures match the register. Target shows.                    |             |           |
| UAT-M13-02 | US-M13-09, US-M13-07            | P1  | Manager, web             | Funnel open         | 1) Click View list on a stage.                              | Filtered register opens with the same total.                 |             |           |
| UAT-M13-03 | US-M13-08                       | P1  | Operations, web          | Register open       | 1) Export to Excel and CSV.                                 | No confidential columns.                                     |             |           |
| UAT-M13-04 | US-M13-11                       | P1  | MD, web                  | Placements exist    | 1) Open Vehicles by source.                                 | Percentages add up to 100 and match allocations.             |             |           |
| UAT-M13-05 | US-M13-10                       | P2  | Manager, web             | Email sending ready | 1) Create a weekly schedule. 2) Send now.                   | Delivered to the chosen roles. Run log shows. **Blocked-possible**. |      |           |
| UAT-M13-06 | US-M13-03 to US-M13-06, US-M13-12 | P1 | MD, Branch Manager, Operations | Office internet | 1) Open each role dashboard and time it.                    | Loads in under 2 seconds. Live changes show within 5 seconds. |            |           |
| UAT-M13-07 | US-M13-13                       | P2  | Administrator, web       | Messages sent       | 1) Open communication cost and app adoption.                | Both reports open and agree with the message log.            |             |           |

## M14 Audit log

| ID         | Story                           | Pri | Role and app             | Precondition        | Steps                                                       | Expected result                                              | Pass / Fail | Defect ID |
| ---------- | ------------------------------- | --- | ------------------------ | ------------------- | ----------------------------------------------------------- | ------------------------------------------------------------ | ----------- | --------- |
| UAT-M14-01 | US-M14-01, US-M14-04, US-M14-06 | P1  | Marketing, web           | A quote             | 1) Edit a rate.                                             | Audit row has actor, time, before and after.                 |             |           |
| UAT-M14-02 | US-M14-02, US-M14-05            | P1  | Administrator, web       | Several actions     | 1) Filter by record and person.                             | Correct rows. Reasons for sensitive actions show.            |             |           |
| UAT-M14-03 | US-M14-02, US-M14-03            | P1  | Operations, web          | Signed in           | 1) Open the audit log.                                      | Refused.                                                     |             |           |
| UAT-M14-04 | US-M14-01                       | P1  | Administrator, web       | Signed in           | 1) Look for any way to edit or delete a row.                | None exists.                                                 |             |           |
| UAT-M14-05 | US-M14-07                       | P2  | Administrator, web       | Signed in           | 1) Export the log.                                          | Confidential values are masked for restricted roles.         |             |           |

## M15 Import, export and existing-software link (Phase 3 items)

| ID         | Story                           | Pri | Role and app             | Precondition        | Steps                                                       | Expected result                                              | Pass / Fail | Defect ID |
| ---------- | ------------------------------- | --- | ------------------------ | ------------------- | ----------------------------------------------------------- | ------------------------------------------------------------ | ----------- | --------- |
| UAT-M15-01 | US-M15-04                       | P1  | Manager, web             | Registers           | 1) Export a list.                                           | Export respects permission and scope.                        |             |           |
| UAT-M15-02 | US-M15-05                       | P1  | Administrator, web       | Vendor file         | 1) Import approved vendors.                                 | Vendors load as active. Errors give a file.                  |             |           |
| UAT-M15-03 | US-M15-06, US-M15-07            | P3  | Administrator, web       | Test copy of existing software | 1) Complete a placement. 2) Validate the token. | Token issued. Valid accepted, invalid or reused rejected. **Blocked-possible**. |  |           |
| UAT-M15-04 | US-M15-08, US-M15-09, US-M15-10 | P3  | Administrator, web       | Same                | 1) Run a sync with a broken link.                           | Retries 3 times, then alerts. Outstanding older than 24 hours shows stale. **Blocked-possible**. |   |           |

## M16 System configuration and notification inbox

| ID         | Story                           | Pri | Role and app             | Precondition        | Steps                                                       | Expected result                                              | Pass / Fail | Defect ID |
| ---------- | ------------------------------- | --- | ------------------------ | ------------------- | ----------------------------------------------------------- | ------------------------------------------------------------ | ----------- | --------- |
| UAT-M16-01 | US-M16-01, US-M16-05, US-M16-09 | P1  | Administrator, web       | Signed in           | 1) Change a timer.                                          | Applies within a minute without a release. Audit entry exists. |           |           |
| UAT-M16-02 | US-M16-01                       | P1  | Administrator, web       | Signed in           | 1) Enter a value outside the allowed range.                 | Validation message.                                          |             |           |
| UAT-M16-03 | US-M16-02, US-M16-03, US-M16-07 | P1  | Administrator, web       | AI and WhatsApp set up | 1) Set monthly limits.                                   | Limits are enforced and alerts sent. **Blocked-possible**.   |             |           |
| UAT-M16-04 | US-M16-10, US-M21-11            | P1  | Any user, web and apps   | An old app version  | 1) Open it.                                                 | A blocking update screen shows.                              |             |           |
| UAT-M16-05 | US-M16-08, US-M16-10            | P2  | Administrator, web       | Signed in           | 1) Toggle a feature. 2) Set a user's language.              | Feature appears or disappears. Language applies to messages. Both audited. |   |           |
