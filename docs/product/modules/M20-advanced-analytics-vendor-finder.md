# M20 - Advanced analytics and vendor finder
| Item | Value |
|---|---|
| Phase | 1: US-M20-01 to 06, 13. Phase 2: US-M20-07 to 12 |
| Annexure A | A13, A18 (Phase 1); A19 (Phase 2) |
| Requirements | R-48, R-49, R-53, R-63, R-64 (also R-36, R-50) |
| Backend module (folder) | analytics (N3) |
| Apps | Web, Desktop (finder), Team (finder), Management |

## 1. Purpose and requirements covered
Funnels, vehicle share by source, the vendor finder, and (Phase 2) drill-down analytics at every level. Reads from aggregates, never raw transactional tables.

| Req | How this module satisfies it |
|---|---|
| R-48 | Enquiry conversion funnel by branch, marketing person and period. |
| R-49 | Placement funnel with optional success-rate target. |
| R-53 | Share of vehicles by source (own fleet, owner, broker, broker-cum-owner). |
| R-63 | Company to zone, region, branch, employee, client, vendor, route analytics with drill-down (Phase 2). |
| R-64 | Vendor finder: lowest, average, last rate, reliability, one-tap contact. |

## 2. Screens per app
| Screen | Purpose | Web | Desktop | Partner | Team | Mgmt |
|---|---|---|---|---|---|---|
| Enquiry funnel | Received to converted | Y | - | - | - | Y |
| Placement funnel | Requested, placed, failed | Y | - | - | - | Y |
| Vehicles by source | Share and trend | Y | - | - | - | Y |
| Vendor finder | Route and vehicle search | Y | Y | - | Y | Y |
| Analytics explorer (P2) | Drill-down, compare, heatmap | Y | - | - | - | Y |
| Trend alerts (P2) | Rate spike, falling conversion | Y | - | - | - | Y |
| Saved views (P2) | Favourites, schedule | Y | - | - | - | Y |
| Funnel target settings | Targets and limits | Y | - | - | - | - |

- Enquiry funnel stages: enquiries received, good rates obtained, rate sent to client in time, lost because rate not updated, converted.
- Vendor finder columns: vendor, type, base city, app user, lowest rate (date), average rate (period), last rate (date), trips, quotes given/won, reliability score, contact buttons.

## 3. User stories

### US-M20-01 - Enquiry conversion funnel
**As a** Chief Marketing Officer, **I want** to see how many enquiries become business, **so that** I know where we lose them.
- Phase: 1 | Requirements: R-48 | Priority: Must
**Acceptance criteria**
1. **Given** 1,000 enquiries received in the period, 500 with good rates, 100 rate-sent in time, 400 RATE_NOT_UPDATED, 100 CONVERTED **When** I open the funnel **Then** each stage shows count and percentage of the previous stage and of total.
2. **Given** I filter by branch, marketing person and period **When** applied **Then** counts recalculate and match the enquiry register.
3. **Given** I tap a stage **When** it opens **Then** I see the list of enquiries in that stage (M13 drill).
4. **Given** I am a Marketing executive **When** I open it **Then** I see only my own funnel (scope OWN).
**Validations and edge cases:** CONTRACT and RFQ types can be filtered out; the 1,000/500/400/100 numbers are ATOL's illustration only; period is in IST; an enquiry counts in the period it was created.

### US-M20-02 - Placement funnel with optional target
**As a** General Manager, **I want** requested, placed and failed placements with a success rate, **so that** I can compare zones.
- Phase: 1 | Requirements: R-49 | Priority: Must
**Acceptance criteria**
1. **Given** 800 requested, 500 placed, 300 failed **When** I open the funnel **Then** success rate shows 62.5%.
2. **Given** a target of 70% is set **When** I view it **Then** actual is shown against target with a red/green marker.
3. **Given** no target is set **When** I view it **Then** no target marker appears.
4. **Given** I am a GM with assigned zones **When** I view it **Then** only branches in my zones appear.
5. **Given** failed placements **When** I drill in **Then** reasons from reason codes are grouped.
**Validations and edge cases:** partially placed counts proportional vehicles (placed vehicles / requested vehicles) and the unit (placements or vehicles) is shown (Assumed); CANCELLED by client is shown separately.

### US-M20-03 - Vehicle share by source
**As a** Director, **I want** the share of vehicles from own fleet, owners, brokers and broker-cum-owners, **so that** I can track broker dependence (about 90% today).
- Phase: 1 | Requirements: R-53 | Priority: Must
**Acceptance criteria**
1. **Given** allocation lines with source recorded **When** I open the view **Then** a chart and table show each source's count and percentage per period.
2. **Given** I filter by zone or branch **When** applied **Then** shares recompute within scope.
3. **Given** a line without source (legacy import) **When** counted **Then** it appears as "Unknown" and is not hidden.
4. **Given** I tap a source **When** it opens **Then** the allocation list appears.
**Validations and edge cases:** only CONFIRMED and COMPLETED lines count; trend by month.

### US-M20-04 - Vendor finder by route and vehicle
**As a** Marketing executive, **I want** to see which vendors served a route and vehicle type, with prices and reliability, **so that** I can pick or call the best ones.
- Phase: 1 | Requirements: R-64 | Priority: Must
**Acceptance criteria**
1. **Given** I choose Mumbai to Delhi, 32 ft container, last 3 months **When** I search **Then** vendors are listed with lowest, average and last rate, trips, reliability.
2. **Given** I sort by lowest rate **When** applied **Then** the list reorders; sort by best score is also available.
3. **Given** I enable "nearby routes" **When** searching **Then** vendors on adjacent routes appear marked as such.
4. **Given** a blacklisted vendor **When** the list is built **Then** the vendor is hidden (or shown struck through only to roles with blacklist access).
5. **Given** no history **When** I search **Then** "no vendors with history" and a link to matching (M05) appear.
**Validations and edge cases:** period options month-to-date, 1, 3, 6, 12 months; filters route, vehicle type, period, season, branch, vendor type; rates are from completed placements.

### US-M20-05 - Contact a vendor in one tap from the finder
**As an** Operations executive, **I want** to call or WhatsApp a vendor from the finder, **so that** I can ask for a rate immediately.
- Phase: 1 | Requirements: R-64 | Priority: Must
**Acceptance criteria**
1. **Given** a vendor row **When** I tap Call **Then** the phone dialer opens with the primary contact number.
2. **Given** a vendor row **When** I tap WhatsApp **Then** a chat opens in the shared WhatsApp inbox (M17) linked to the vendor.
3. **Given** a live requirement is open **When** I tap "Send requirement" **Then** the vendor is added to its recipients and the message is queued; the vendor must be active and not blacklisted.
4. **Given** the vendor has no WhatsApp number **When** shown **Then** the WhatsApp button is disabled with a reason.
**Validations and edge cases:** each contact action is logged in audit (call/WhatsApp initiated).

### US-M20-06 - Permissions on finder rates
**As a** System, **I want** finder rates to follow field permissions, **so that** confidential rates are not exposed.
- Phase: 1 | Requirements: R-64, R-36 | Priority: Must
**Acceptance criteria**
1. **Given** I hold the vendor (buy) rate group **When** I open the finder **Then** rates are shown.
2. **Given** I do not hold it **When** the finder loads **Then** rate columns are absent from the API response, not just hidden.
3. **Given** client (sell) rates or margin **When** the finder loads **Then** they are never included for any role (not a finder field).
4. **Given** I export the finder **When** exported **Then** the same fields are omitted.
**Validations and edge cases:** scope filter applies to "branch" filter options.

### US-M20-07 - Drill down from company to the record
**As a** Managing Director, **I want** to tap any number and descend company, zone, region, branch, person, record, **so that** I find causes.
- Phase: 2 | Requirements: R-63 | Priority: Must
**Acceptance criteria**
1. **Given** a company figure **When** I tap it **Then** the next level splits by zone, then region, branch, employee, then the list of records.
2. **Given** I am a Zonal Head **When** I open the same figure **Then** it starts at my zone and cannot go above.
3. **Given** the final list **When** I tap a row **Then** the record opens if I have access, else a "no access" notice.
4. **Given** the breadcrumb **When** I tap a parent level **Then** filters are preserved.
**Validations and edge cases:** totals at each level equal the sum of children.

### US-M20-08 - Compare periods
**As a** Managing Director, **I want** to compare month-to-date, this month vs last month, same month last year or custom ranges, **so that** I see trends.
- Phase: 2 | Requirements: R-63 | Priority: Must
**Acceptance criteria**
1. **Given** a metric **When** I choose "this month vs last month" **Then** both values and the % change show.
2. **Given** a custom range **When** the start is after the end **Then** a validation error appears.
3. **Given** unequal period lengths (month-to-date vs full month) **When** compared **Then** the label states it and offers "same day count".
**Validations and edge cases:** maximum range 24 months.

### US-M20-09 - Heatmaps
**As a** Director, **I want** heatmaps of busiest routes and workload by hour and day, **so that** I plan capacity.
- Phase: 2 | Requirements: R-63 | Priority: Should
**Acceptance criteria**
1. **Given** a period **When** I open the route heatmap **Then** origins vs destinations are coloured by requirement count.
2. **Given** workload by hour/day **When** I open it **Then** a grid shows tasks created per hour of week.
3. **Given** a cell **When** tapped **Then** the underlying records list.
**Validations and edge cases:** minimum 100 records otherwise "low data" label (Assumed).

### US-M20-10 - Trend alerts
**As a** Director, **I want** alerts on rate spikes, falling conversion, vendors going inactive and slipping branches, **so that** I act early.
- Phase: 2 | Requirements: R-63 | Priority: Should
**Acceptance criteria**
1. **Given** a route's weekly average rises 20% vs 3-month average **When** the nightly job runs **Then** an alert is sent to subscribed users.
2. **Given** conversion drops 10 points vs last month **When** the job runs **Then** the CMO is alerted.
3. **Given** I unsubscribe from a rule **When** saved **Then** no further alerts of that rule reach me.
4. **Given** the same condition persists **When** the job runs again **Then** no duplicate alert is sent within 7 days.
**Validations and edge cases:** thresholds configurable in M16.

### US-M20-11 - Saved views and favourites
**As a** Director, **I want** to save analytics views and mark favourites, **so that** I reopen them quickly.
- Phase: 2 | Requirements: R-63 | Priority: Should
**Acceptance criteria**
1. **Given** a filtered view **When** I save it with a name **Then** it appears in my favourites.
2. **Given** I schedule it **When** set **Then** it is delivered by email or WhatsApp at the chosen time (M13).
3. **Given** my permissions later shrink **When** I open a saved view **Then** it shows only what I can now see.
**Validations and edge cases:** names unique per user; maximum 50 views (Assumed).

### US-M20-12 - Analyse by client, vendor, route and employee
**As a** Chief Marketing Officer, **I want** analytics views per client, vendor, route and employee, **so that** I understand each dimension.
- Phase: 2 | Requirements: R-63 | Priority: Must
**Acceptance criteria**
1. **Given** a client **When** I open it **Then** enquiries, conversion, lost reasons and quoted vs placed rates show (rates only if I hold the field group).
2. **Given** a vendor **When** I open it **Then** quotes, wins, competitiveness, reliability and inactivity show.
3. **Given** a route **When** I open it **Then** rate trend, season pattern, demand and vendor count show.
4. **Given** an employee **When** I open it **Then** enquiries handled, rates sent in time, emails answered, escalations received show; I need scope over that employee.
**Validations and edge cases:** CFO cannot see operational performance of other branches (per matrix).

### US-M20-13 - Configure funnel targets and the rate-not-updated limit
**As a** System administrator, **I want** to set funnel targets and the time limit, **so that** ATOL's policy drives alerts and reports.
- Phase: 1 | Requirements: R-49, R-50 | Priority: Must
**Acceptance criteria**
1. **Given** I set a placement success target of 70% for the company **When** saved **Then** funnels show it.
2. **Given** I set the rate-not-updated limit to 4 hours (Assumed default) **When** saved **Then** M03/M07 use it for new enquiries.
3. **Given** a target outside 0-100 **When** I save **Then** validation fails.
4. **Given** a branch-level target **When** set **Then** it overrides the company target for that branch.
**Validations and edge cases:** changes are audited; a changed limit applies only to future enquiries.

## 4. Module-level validations and edge cases
- All figures permission- and scope-filtered server-side.
- Aggregates refresh at least every 15 minutes (Assumed); funnels from live counts for the current day.
- Zero-division shows "-" not 0%.

## 5. Phase
Phase 1: 01-06, 13. Phase 2: 07-12.

## 6. Dependencies
M03, M04, M05, M06, M07, M09, M10, M12, M13, M17.

## 7. Open questions
- Q-24: time limit for rate sent and success target. Default: 4 h immediate / 24 h others; no target.
- Q-08: field matrix for finder rates. Default: vendor rates visible to operational and marketing roles.
