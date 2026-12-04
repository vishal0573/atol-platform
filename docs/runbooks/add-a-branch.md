# Add a branch

Who: an ATOL admin with the `org.manage` permission. A branch belongs to a region, which belongs to a zone; the zone follows the region (`apps/api/src/modules/org`). Everything a user sees is filtered by the branch, so a branch with no people or working hours does not work well. Do the steps in order.

## Before you start

Have ready: branch code (2 to 12 letters, digits, `-` or `_`, for example `PUN`), branch name, the region (create the region first if it is new: Organisation > Regions), address, 1 to 5 phone numbers (Indian mobile or STD landline), the location (city) from the locations master, the branch manager as an employee record, working days and hours, and the list of pin codes or locations the branch covers.

## Steps in the portal

1. **Administration > Organisation** (`/admin/org`) > **Branches** > **Add branch**.
2. Fill code, name, region, location, address, phones and manager. The code cannot be changed later; check it. Save. If no manager is chosen the system warns `NO_BRANCH_MANAGER`: set one as soon as possible, escalations need it.
3. Open the new branch (`/admin/org/branches/<id>`). Set the **working hours** for each day. Timers and escalations count only working time of the branch (CLAUDE.md), so this is not optional. Save.
4. Set **coverage** (the places the branch serves).
5. Add the branch **holidays** if they differ from the company calendar (Administration > Holidays).
6. Create or move the branch's employees (Administration > Employees > add, or open an employee and add the branch). Give them their roles. People only see data of their own branch, region or zone as their role allows.
7. WhatsApp: if the branch uses a separate sender number, tell the developer. Today messages go through the company number, so nothing to do.

## Check it worked

- The branch shows on the org chart (`/admin/org-chart`) under the right region and zone with its manager.
- On the branch page, the working-hours table shows the hours you saved.
- Log in as the branch manager (or a test user in that branch): the dashboard opens, and an enquiry created for that branch appears for them and not for another branch's users.
- Reports for the region now include the branch (allow the next analytics refresh, up to 15 minutes).

## Developer notes

- API: `POST /api/v1/branches`, `PUT /api/v1/branches/:id/working-hours`, `PUT /api/v1/branches/:id/coverage` (spec in doc 03; permissions `org.view`, `org.manage`).
- A new branch is data, not code: no deploy needed. Branches are never hard-deleted; a branch with active employees cannot be deactivated.
- Seeds (`pnpm --filter @atol/api db:seed`) create the demo structure only for development databases; never run the seed on production for this.
