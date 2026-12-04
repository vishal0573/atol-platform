-- ATOL-702 read path (load test D-LT-2, D-LT-5). Plain CREATE INDEX (the migration runs in a transaction); on a large
-- production table run the same statements by hand with CREATE INDEX CONCURRENTLY first (IF NOT EXISTS makes this a no-op).

-- Enquiry and placement lists: the branch / own scope filter, `deleted_at IS NULL` and the default sort (created_at DESC)
-- in one small index. The COUNT(*) under a branch scope was a bitmap heap scan with a heap filter on deleted_at; with
-- these it is an index-only scan, and the page query reads the first 25 index entries in order.
CREATE INDEX IF NOT EXISTS "enquiries_active_branch_created_idx" ON "enquiries"("branch_id", "created_at" DESC) WHERE "deleted_at" IS NULL;
CREATE INDEX IF NOT EXISTS "enquiries_active_owner_created_idx" ON "enquiries"("owner_id", "created_at" DESC) WHERE "deleted_at" IS NULL;
CREATE INDEX IF NOT EXISTS "placements_active_branch_created_idx" ON "placements"("branch_id", "created_at" DESC) WHERE "deleted_at" IS NULL;
CREATE INDEX IF NOT EXISTS "placements_active_owner_created_idx" ON "placements"("owner_id", "created_at" DESC) WHERE "deleted_at" IS NULL;

-- Message cost report (`whatsapp/cost.service.ts`, M08 US-M08-08): month range on created_at, SUPPRESSED rows excluded,
-- grouped by branch / channel / category / template. Covering, so the month is an index-only scan instead of a bitmap
-- scan of every message row of the month. Partial on the same predicate the queries use (`status NOT IN ('SUPPRESSED')`).
CREATE INDEX IF NOT EXISTS "messages_cost_cover_idx" ON "messages"("created_at") INCLUDE ("branch_id", "channel", "cost_category", "template_id", "billable", "cost_paise") WHERE "status" <> 'SUPPRESSED';

-- Live part of the analytics reports (dashboards, funnels, loss, vehicle source): every report reads the materialized view
-- for the days before the last refresh and the plain grouped view `v_*` for the days since. `day >= X` / `month >= X` on
-- the view output arrives in the base table scan as an expression on created_at, which no plain index serves, so each call
-- scanned every enquiry / placement / allocation. These expression indexes carry the exact expressions and predicates of the
-- views (migration 20261204200000), so the planner can use them; change them together with the views.
CREATE INDEX IF NOT EXISTS "enquiries_funnel_day_idx" ON "enquiries"((("created_at" AT TIME ZONE 'Asia/Kolkata')::date), "branch_id") WHERE "deleted_at" IS NULL AND "status" NOT IN ('DRAFT', 'SCHEDULED');
CREATE INDEX IF NOT EXISTS "placements_funnel_day_idx" ON "placements"((("created_at" AT TIME ZONE 'Asia/Kolkata')::date), "branch_id") WHERE "deleted_at" IS NULL AND "status" <> 'DRAFT';
CREATE INDEX IF NOT EXISTS "placements_failed_month_idx" ON "placements"(((date_trunc('month', "created_at" AT TIME ZONE 'Asia/Kolkata'))::date), "branch_id") WHERE "deleted_at" IS NULL AND "status" = 'FAILED';
CREATE INDEX IF NOT EXISTS "placement_allocations_source_month_idx" ON "placement_allocations"(((date_trunc('month', COALESCE("confirmed_at", "created_at") AT TIME ZONE 'Asia/Kolkata'))::date)) WHERE "status" IN ('CONFIRMED', 'COMPLETED');
