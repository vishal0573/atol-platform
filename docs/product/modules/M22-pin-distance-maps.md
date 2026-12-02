# M22 - PIN codes, route distance and maps
| Item | Value |
|---|---|
| Phase | 1: US-M22-01, 02, 04, 05. Phase 2: US-M22-03 |
| Annexure A | A18 (Phase 1), A22 (map view, Phase 2) |
| Requirements | R-67 (Recommended) |
| Backend module (folder) | masters (locations, pincodes, routes) |
| Apps | Web, Desktop, Team, Management |

## 1. Purpose and requirements covered
Fewer typing errors and better route data.

| Req | How this module satisfies it |
|---|---|
| R-67 | PIN code fills city, district, state; road distance for routes; map view of branches, vendors and routes. |

## 2. Screens per app
| Screen | Purpose | Web | Desktop | Partner | Team | Mgmt |
|---|---|---|---|---|---|---|
| PIN field (all address forms) | Auto-fill | Y | Y | - | Y | - |
| Location search | Typo-tolerant | Y | Y | Y | Y | Y |
| Route detail | Distance, override | Y | - | - | - | - |
| Map view (P2) | Branches, vendors, routes | Y | - | - | - | Y |

- Route fields: origin, destination, stops, return route, distance_km, distance_source (CALCULATED/MANUAL).

## 3. User stories

### US-M22-01 - Fill city, district and state from a PIN code
**As a** Marketing executive, **I want** to type a PIN and see city, district and state, **so that** I avoid spelling mistakes.
- Phase: 1 | Requirements: R-67 | Priority: Should
**Acceptance criteria**
1. **Given** PIN 400001 **When** I leave the field **Then** city, district and state fill from the India Post table, editable only by choosing another PIN.
2. **Given** an unknown PIN **When** I leave the field **Then** "PIN not found" appears and I can pick the city manually.
3. **Given** a PIN with several localities **When** it resolves **Then** I choose the locality from a short list.
4. **Given** the entry is not 6 digits **When** I submit **Then** a validation error appears.
**Validations and edge cases:** lookup works offline from a local table (no external call); state must match city.

### US-M22-02 - Calculate road distance for each route
**As a** System, **I want** to calculate road distance when a route is saved, **so that** it appears in reports and matching.
- Phase: 1 | Requirements: R-67 | Priority: Should
**Acceptance criteria**
1. **Given** a route Mumbai to Bengaluru is created **When** saved **Then** a distance in km is calculated via the maps service and cached with distance_source CALCULATED.
2. **Given** an existing cached distance **When** the route is edited without origin/destination change **Then** no new call is made.
3. **Given** a route with stops **When** saved **Then** the distance covers the stops in order.
4. **Given** the maps service fails **When** saving **Then** the route saves with distance blank and a retry job queued.
**Validations and edge cases:** the return route stores its own distance; origin cannot equal destination.

### US-M22-03 - View branches, vendors and routes on a map
**As a** Branch Manager, **I want** a map of branches, vendor bases and routes, **so that** I see coverage gaps.
- Phase: 2 | Requirements: R-67 | Priority: Could
**Acceptance criteria**
1. **Given** the map **When** it opens **Then** branches show as pins, vendor base locations as clustered dots, and a selected route as a line.
2. **Given** my scope is a region **When** it loads **Then** only branches and vendors of that region appear.
3. **Given** I tap a vendor dot **When** a card opens **Then** name, type and call button show; rates only if permitted.
**Validations and edge cases:** locations without coordinates are listed as "not on map".

### US-M22-04 - Search locations tolerant to spelling
**As a** Staff user, **I want** location search to understand spelling variants, **so that** Bangalore and Bengaluru match.
- Phase: 1 | Requirements: R-67 | Priority: Must
**Acceptance criteria**
1. **Given** I type "bangalor" **When** I search **Then** Bengaluru appears first (trigram match plus alias).
2. **Given** "Bombay" **When** I search **Then** Mumbai is returned.
3. **Given** no match **When** I search **Then** "no location" appears and administrators can be asked to add one (US-M02-01).
4. **Given** two cities with similar names in different states **When** listed **Then** the state is shown to disambiguate.
**Validations and edge cases:** results return in under 300 ms (Assumed).

### US-M22-05 - Override distance and handle service outage
**As a** System administrator, **I want** to correct a route's distance manually, **so that** wrong or missing values do not block work.
- Phase: 1 | Requirements: R-67 | Priority: Should
**Acceptance criteria**
1. **Given** a route **When** I enter a manual distance **Then** distance_source becomes MANUAL and automatic recalculation no longer overwrites it.
2. **Given** I click "Recalculate" **When** the service is available **Then** the value is replaced and the source returns to CALCULATED.
3. **Given** a negative or over 6,000 km value **When** I save **Then** validation fails.
4. **Given** the service is down **When** staff post a requirement **Then** posting is never blocked by missing distance.
**Validations and edge cases:** all changes audited.

## 4. Module-level validations and edge cases
- Aliases are unique across locations.
- Distance is informational; it does not drive timers or rates in Phase 1.

## 5. Phase
Phase 1: 01, 02, 04, 05. Phase 2: 03.

## 6. Dependencies
M02 (locations, routes), M05 (vendor base), M14 (audit), Google Maps (cached) and India Post table.

## 7. Open questions
None. Default: R-67 is Recommended, needs ATOL approval before build.
