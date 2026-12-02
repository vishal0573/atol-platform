# M09 - Rate history and intelligence

| Item | Value |
|---|---|
| Phase | Phase 1: US-M09-01 to 06 (benchmarks on every quote). Phase 2: US-M09-07 to 11 (seasonal, regional, exceptions, historical import, comparison) |
| Annexure A | A11 (Phase 1), A19 and A22 (Phase 2) |
| Requirements | R-23, R-24, R-51 (also touches R-32, R-47) |
| Backend module (folder) | rates |
| Apps | Web, Desktop, Team, Management (Partner app never sees benchmarks) |

## 1. Purpose and requirements covered

Every new quote is shown next to what ATOL actually paid before on the same route and vehicle type, so staff can tell whether the market moved or a quote is inflated. Benchmarks are computed from completed placements (the `rate_history` table, partitioned by month), not from raw quotes.

| Requirement | How this module satisfies it |
|---|---|
| R-23 | Last placed rate, variance and sample size attached to every quote in the quote grid (M06) |
| R-24 | 1/3/6/12-month averages, min, max, median; seasonal and regional analysis (Phase 2) |
| R-51 | Month-to-date (MTD) average beside the period averages, compared with last month |
| R-47 | Own-fleet internal rates excluded from market benchmarks by default |
| R-32 | Return-load advantage view compares origin-side and destination-side vendors |

## 2. Screens per app

| Screen | Purpose | Web | Desktop | Partner | Team | Mgmt |
|---|---|---|---|---|---|---|
| Benchmark strip (on Quote grid) | Last rate, MTD, 1/3/6/12-month average, variance per quote | Y | Y | - | Y | Y |
| Route rate history | Monthly averages per route and vehicle type | Y | Y | - | Y | Y |
| Seasonal view (Phase 2) | Monthly averages across years | Y | - | - | - | Y |
| Regional and return-load view (Phase 2) | Origin-side vs destination-side vendor rates | Y | - | - | - | Y |
| Broker and branch comparison (Phase 2) | Who quotes above or below average | Y | - | - | - | Y |
| Exceptions list (Phase 2) | Placements well above benchmark | Y | - | - | - | Y |
| Historical rate import (Phase 2) | Upload past placements with rates | Y | - | - | - | - |

Key fields: route, vehicle type, period selector (MTD, 1, 3, 6, 12 months, custom), basis toggle (completed placements / all quotes), sample size (n), min, max, median, average, variance %, last placed rate and date.

## 3. User stories

### US-M09-01 - See the last placed rate beside every quote
**As a** Marketing executive, **I want** the last placed rate for the same route and vehicle type shown next to every quote, **so that** I can tell at a glance whether a quote is fair.
- Phase: 1 | Requirements: R-23 | Priority: Must

**Acceptance criteria**
1. **Given** a placement for Mumbai to Bangalore, 32 ft container, with a completed placement 15 days ago at Rs 10,000, **When** a vendor quotes Rs 12,000, **Then** the quote row shows "Last placed Rs 10,000 on 18-Nov-2026" and variance +20%.
2. **Given** no completed placement exists for that route and vehicle type, **When** a quote arrives, **Then** the benchmark cells show "No history" and no variance colour is applied.
3. **Given** the benchmark is attached when the quote is written, **When** a later placement changes the last rate, **Then** the stored benchmark on the earlier quote is not rewritten (the grid shows the live value, the quote record keeps the value at write time).
4. **Given** a user without the vendor-rate field group, **When** they open the grid, **Then** the benchmark cells are hidden server-side (M12).

**Validations and edge cases:**
- Route match uses route_id plus vehicle_type_id; a reversed route is a different route, shown separately under return-route comparison.
- If the last placement is older than 12 months, show it with an "old data" badge (Assumed).

### US-M09-02 - See month-to-date average against last month
**As a** Marketing executive, **I want** a month-to-date average beside the longer averages, **so that** I can see this month's movement so far.
- Phase: 1 | Requirements: R-51 | Priority: Must

**Acceptance criteria**
1. **Given** it is 14-Dec-2026 and 6 completed placements exist on the route since 01-Dec, **When** I open the benchmark strip, **Then** MTD shows the average of those 6 with n=6 and a comparison with the full November average.
2. **Given** it is the 1st of a month with no placements yet, **When** I open the strip, **Then** MTD shows "No placements this month" and the 1-month average is still shown.
3. **Given** MTD has n below the minimum sample (default 3, Assumed), **When** displayed, **Then** it carries a "low sample" badge.

**Validations and edge cases:**
- Month boundaries use Asia/Kolkata time.
- MTD counts placements by `placed_at` (confirmation time), not creation time.

### US-M09-03 - See 1/3/6/12-month averages, min, max, median and sample size
**As a** Marketing executive, **I want** period averages with min, max, median and the number of trips behind them, **so that** three trips are not read like three hundred.
- Phase: 1 | Requirements: R-24 | Priority: Must

**Acceptance criteria**
1. **Given** a route has 40 completed placements in 6 months, **When** I select 6 months, **Then** average, min, max, median and n=40 are shown for the selected vehicle type.
2. **Given** I change the period to 12 months, **When** the view refreshes, **Then** all figures recompute within 2 seconds and the sample size updates.
3. **Given** a period contains no placements, **When** displayed, **Then** the cell shows a dash, not zero.
4. **Given** a custom period is chosen, **When** end date is before start date, **Then** the form blocks with "End date must be after start date".

**Validations and edge cases:**
- Same month last year is also shown as a seasonal comparison point.
- Money is stored in paise and rendered in Indian format.

### US-M09-04 - Compute benchmarks from completed placements only
**As the** System, **I want** benchmarks calculated from completed placements with an all-quotes toggle, **so that** rejected low quotes do not distort the average.
- Phase: 1 | Requirements: R-23, R-24 | Priority: Must

**Acceptance criteria**
1. **Given** an allocation line reaches CONFIRMED with an agreed rate, **When** the placement or line moves to COMPLETED, **Then** one `rate_history` row is written with route, vehicle type, vendor, branch, rate_paise, placed_at and source_vehicle.
2. **Given** a quote is NOT_SELECTED or WITHDRAWN, **When** benchmarks are computed, **Then** it is excluded in the default basis.
3. **Given** I switch the basis toggle to "All quotes", **When** the view reloads, **Then** figures use SUBMITTED, SELECTED and NOT_SELECTED quotes and the header reads "Market sense (all quotes)".
4. **Given** a placement is FAILED or CANCELLED, **When** benchmarks are computed, **Then** it never contributes.

**Validations and edge cases:**
- A reopened or corrected completed placement updates its rate_history row and writes an audit entry (M14).
- Partial placements contribute one row per completed allocation line.

### US-M09-05 - See variance against benchmark with colour
**As a** Marketing executive, **I want** each quote coloured against the benchmark, **so that** costly quotes stand out.
- Phase: 1 | Requirements: R-23 | Priority: Must

**Acceptance criteria**
1. **Given** a quote Rs 12,000 and benchmark average Rs 10,000, **When** the grid renders, **Then** the variance shows +20% in the "above" colour.
2. **Given** a variance within +/-5% (default thresholds, configurable in M16, Assumed), **When** rendered, **Then** the colour is neutral; below -5% it is green; above +15% it is red.
3. **Given** the colour is the only signal, **When** rendered, **Then** the text and an arrow icon also show direction (accessibility).
4. **Given** sample size under 3, **When** rendered, **Then** variance colour is muted with the "low sample" badge.

**Validations and edge cases:**
- Variance is relative to the benchmark selected by the user (default 3-month average, Assumed).

### US-M09-06 - Exclude own-fleet internal rates from market benchmarks
**As the** System, **I want** own-fleet allocations kept out of market benchmarks by default, **so that** internal transfer rates do not distort market prices.
- Phase: 1 | Requirements: R-47 | Priority: Must

**Acceptance criteria**
1. **Given** an allocation line with source OWN, **When** it completes, **Then** the rate_history row has source_vehicle = OWN and is excluded from market averages.
2. **Given** a System administrator enables "include own fleet" in M16, **When** benchmarks recompute, **Then** OWN rows are included and the header shows "includes own fleet".
3. **Given** a rate report for own-fleet utilisation, **When** run, **Then** OWN rows are still visible there.

**Validations and edge cases:**
- Own-fleet rates are internal and fall under the confidential field group for commercial data (M12).

### US-M09-07 - View seasonal rate analysis across years
**As a** Marketing executive, **I want** monthly averages for a route compared across years, **so that** I know which months rates rise or fall.
- Phase: 2 | Requirements: R-24 | Priority: Should

**Acceptance criteria**
1. **Given** 24 months of history on a route, **When** I open the Seasonal view, **Then** a chart shows each month's average for each year side by side with n.
2. **Given** only 8 months of history, **When** opened, **Then** the view shows available months and a note "Less than 12 months of history".
3. **Given** I select a vehicle type, **When** applied, **Then** only that type is analysed.

**Validations and edge cases:**
- Months with n below 3 are drawn hollow.
- Depends on US-M09-10 for early data (Q-10).

### US-M09-08 - View regional rate analysis and return-load advantage
**As a** Marketing executive, **I want** rates compared by region and by origin-side versus destination-side vendors, **so that** I can exploit cheaper return vehicles.
- Phase: 2 | Requirements: R-24, R-32 | Priority: Should

**Acceptance criteria**
1. **Given** placements on Mumbai to Delhi, **When** I open the Return-load view, **Then** averages are shown for vendors based at origin and for vendors based at destination (or on the linked return route).
2. **Given** destination-side vendors average 8% lower, **When** displayed, **Then** the advantage is shown as "Return-load advantage 8%".
3. **Given** a region has no placements, **When** the regional view loads, **Then** that region shows "No data" and is not ranked.

**Validations and edge cases:**
- Vendor side is derived from vendor base_location and return-route mapping.

### US-M09-09 - View exceptions: placements well above benchmark
**As a** Director, **I want** a list of placements priced well above benchmark with who selected them, **so that** I can question costly choices.
- Phase: 2 | Requirements: R-23 | Priority: Should

**Acceptance criteria**
1. **Given** a placement completed at more than +20% over its 3-month average (threshold configurable, Assumed), **When** the nightly job runs, **Then** it appears in the Exceptions list with route, vendor, selector, variance and reason remark.
2. **Given** I filter by branch or selector, **When** applied, **Then** only matching rows show.
3. **Given** I am a Branch Manager, **When** I open the list, **Then** I see only my branch.
4. **Given** a row, **When** I tap it, **Then** the placement detail and the audit trail open.

**Validations and edge cases:**
- Rates are vendor (buy) rates, visible per the confidential matrix.

### US-M09-10 - Import historical placements with rates
**As a** System administrator, **I want** to import 12 to 24 months of past placements with rates, **so that** benchmarks work from the first day.
- Phase: 2 | Requirements: R-24 | Priority: Should

**Acceptance criteria**
1. **Given** a valid Excel file in the template, **When** I upload it, **Then** a preview shows valid and invalid rows and nothing is saved until I approve (M15).
2. **Given** any row has an unknown route, vehicle type or negative rate, **When** validated, **Then** an error file is returned and nothing is partially imported.
3. **Given** approval, **When** import completes, **Then** rows land in rate_history flagged source = IMPORT and benchmark views include them.
4. **Given** a duplicate row (same route, vehicle, vendor, date, rate), **When** detected, **Then** it is skipped and listed in the report.

**Validations and edge cases:**
- Phase note: the blueprint lists "historical rate import" in Phase 2, but Q-10 asks whether ATOL can export this data; if available early, it may be pulled forward.

### US-M09-11 - Compare brokers and branches above or below average
**As a** Regional Manager, **I want** to see which brokers and branches consistently quote or buy above or below average, **so that** I can coach or change vendors.
- Phase: 2 | Requirements: R-24 | Priority: Should

**Acceptance criteria**
1. **Given** a period and route group, **When** I open the comparison, **Then** each broker and branch in my region shows average variance vs benchmark and n.
2. **Given** I try to open a branch outside my region, **When** requested, **Then** access is denied by data scope.
3. **Given** a broker with fewer than 3 quotes, **When** listed, **Then** the row is marked "low sample".

**Validations and edge cases:**
- Cross-branch performance visibility follows the confidential matrix (own area only for RM).

## 4. Module-level validations and edge cases
- Rate values are positive integers in paise; display rounds to whole rupees.
- Route, vehicle type and period are mandatory for any benchmark call.
- Benchmarks are cached in aggregates and refreshed on placement completion; a read never takes more than 2 seconds.
- Spelling differences of cities are resolved via location aliases (M02).
- Two-part rate (Q-01): benchmark is computed on the total of both parts until clarified (Assumed).

## 5. Phase
Phase 1 delivers US-M09-01 to 06. Phase 2 delivers US-M09-07 to 11.

## 6. Dependencies
M02 (routes, vehicle types, locations), M04 (completed placements, allocations), M05 (vendor source), M06 (quote grid host), M12 (confidential rates), M14 (audit), M15 (import), M16 (thresholds).

## 7. Open questions
- Q-01: if a rate has two parts, benchmarks use the sum (Assumed).
- Q-10: past placements export; until answered, benchmarks start empty and low-sample badges show.
