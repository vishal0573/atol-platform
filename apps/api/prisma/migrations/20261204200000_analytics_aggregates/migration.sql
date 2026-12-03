-- Sprint 5 analytics (ATOL-515, ATOL-520, ATOL-521): indexes for registers, refresh bookkeeping, fact views and
-- materialized views. Days and months are Asia/Kolkata calendar days (M20: "period is in IST").
-- Every materialized view is the SELECT of a plain grouped view (`v_*`) so the live part of a report (days since the last
-- refresh) and the stored part come from one definition. Each materialized view has a UNIQUE index on plain columns so
-- REFRESH MATERIALIZED VIEW CONCURRENTLY works (readers are never blocked).

-- CreateIndex (register date filters and live "today" funnels)
CREATE INDEX "enquiries_created_at_idx" ON "enquiries"("created_at");
CREATE INDEX "placements_created_at_idx" ON "placements"("created_at");
CREATE INDEX "quotes_received_at_idx" ON "quotes"("received_at");

-- CreateTable
CREATE TABLE "analytics_refresh_state" (
    "name" VARCHAR(60) NOT NULL,
    "refreshed_at" TIMESTAMPTZ(3) NOT NULL,
    "duration_ms" INTEGER NOT NULL DEFAULT 0,
    "row_count" INTEGER NOT NULL DEFAULT 0,
    "status" VARCHAR(10) NOT NULL DEFAULT 'OK',
    "error" VARCHAR(500),

    CONSTRAINT "analytics_refresh_state_pkey" PRIMARY KEY ("name")
);

-- ---------------------------------------------------------------------------------------------------------------
-- Enquiry funnel (M20 US-M20-01). One row per (day created, branch, owner, enquiry type).
-- received = every enquiry that left DRAFT / SCHEDULED; the other columns are the stage flags.
CREATE VIEW "v_funnel_enquiry_daily" AS
SELECT
  (e."created_at" AT TIME ZONE 'Asia/Kolkata')::date AS "day",
  e."branch_id" AS "branch_id",
  e."owner_id" AS "owner_id",
  e."type"::text AS "type",
  count(*)::int AS "received",
  count(*) FILTER (WHERE e."first_quote_at" IS NOT NULL)::int AS "good_rate",
  count(*) FILTER (WHERE e."rate_sent_at" IS NOT NULL AND NOT e."rate_sent_late")::int AS "rate_sent_in_time",
  count(*) FILTER (WHERE e."rate_sent_late")::int AS "rate_sent_late",
  count(*) FILTER (WHERE e."status" = 'RATE_NOT_UPDATED'
                      OR (e."status" = 'CLOSED_LOST' AND rc."code" = 'RATE_NOT_UPDATED'))::int AS "rate_not_updated",
  count(*) FILTER (WHERE e."status" = 'CONVERTED')::int AS "converted",
  count(*) FILTER (WHERE e."status" = 'CLOSED_WON')::int AS "closed_won",
  count(*) FILTER (WHERE e."status" = 'CLOSED_LOST')::int AS "closed_lost",
  count(*) FILTER (WHERE e."status" = 'CLOSED_NO_RESPONSE')::int AS "no_response",
  count(*) FILTER (WHERE e."status" = 'CANCELLED')::int AS "cancelled"
FROM "enquiries" e
LEFT JOIN "reason_codes" rc ON rc."id" = e."reason_id" AND rc."type" = 'LOST'
WHERE e."deleted_at" IS NULL AND e."status" NOT IN ('DRAFT', 'SCHEDULED')
GROUP BY 1, 2, 3, 4;

-- Placement funnel (US-M20-02). requested excludes drafts and client cancellations (shown separately).
CREATE VIEW "v_funnel_placement_daily" AS
SELECT
  (p."created_at" AT TIME ZONE 'Asia/Kolkata')::date AS "day",
  p."branch_id" AS "branch_id",
  p."owner_id" AS "owner_id",
  count(*) FILTER (WHERE p."status" <> 'CANCELLED')::int AS "requested",
  COALESCE(sum(p."qty_required") FILTER (WHERE p."status" <> 'CANCELLED'), 0)::int AS "requested_vehicles",
  count(*) FILTER (WHERE p."status" IN ('FULLY_PLACED', 'COMPLETED'))::int AS "placed",
  COALESCE(sum(p."qty_confirmed") FILTER (WHERE p."status" IN ('FULLY_PLACED', 'COMPLETED')), 0)::int AS "placed_vehicles",
  COALESCE(sum(p."qty_required") FILTER (WHERE p."status" IN ('FULLY_PLACED', 'COMPLETED')), 0)::int AS "placed_required",
  count(*) FILTER (WHERE p."status" = 'PARTIALLY_PLACED')::int AS "partial",
  COALESCE(sum(p."qty_confirmed") FILTER (WHERE p."status" = 'PARTIALLY_PLACED'), 0)::int AS "partial_vehicles",
  COALESCE(sum(p."qty_required") FILTER (WHERE p."status" = 'PARTIALLY_PLACED'), 0)::int AS "partial_required",
  count(*) FILTER (WHERE p."status" = 'FAILED')::int AS "failed",
  COALESCE(sum(p."qty_required") FILTER (WHERE p."status" = 'FAILED'), 0)::int AS "failed_vehicles",
  count(*) FILTER (WHERE p."status" = 'CANCELLED')::int AS "cancelled",
  count(*) FILTER (WHERE p."status" IN ('POSTED', 'QUOTES_RECEIVED', 'VENDOR_SELECTED'))::int AS "open"
FROM "placements" p
WHERE p."deleted_at" IS NULL AND p."status" <> 'DRAFT'
GROUP BY 1, 2, 3;

-- Lost enquiries and failed placements by reason (lost-business and failed-placement analytics). Month created (IST).
-- Enquiries flagged RATE_NOT_UPDATED that are not closed yet carry the "Rate not sent in time" reason.
CREATE VIEW "v_loss_monthly" AS
SELECT
  'ENQUIRY_LOST'::text AS "kind",
  date_trunc('month', e."created_at" AT TIME ZONE 'Asia/Kolkata')::date AS "month",
  e."branch_id" AS "branch_id",
  e."owner_id" AS "owner_id",
  e."client_id" AS "client_id",
  COALESCE(
    e."reason_id",
    (SELECT r."id" FROM "reason_codes" r WHERE r."type" = 'LOST' AND r."code" = 'RATE_NOT_UPDATED' LIMIT 1),
    '00000000-0000-0000-0000-000000000000'::uuid
  ) AS "reason_id",
  count(*)::int AS "n"
FROM "enquiries" e
WHERE e."deleted_at" IS NULL AND e."status" IN ('CLOSED_LOST', 'RATE_NOT_UPDATED')
GROUP BY 1, 2, 3, 4, 5, 6
UNION ALL
SELECT
  'PLACEMENT_FAILED'::text,
  date_trunc('month', p."created_at" AT TIME ZONE 'Asia/Kolkata')::date,
  p."branch_id",
  p."owner_id",
  p."client_id",
  COALESCE(p."reason_id", '00000000-0000-0000-0000-000000000000'::uuid),
  count(*)::int
FROM "placements" p
WHERE p."deleted_at" IS NULL AND p."status" = 'FAILED'
GROUP BY 1, 2, 3, 4, 5, 6;

-- Vehicles by source (US-M20-03): CONFIRMED and COMPLETED allocation lines, month of confirmation (IST).
CREATE VIEW "v_vehicle_source_monthly" AS
SELECT
  date_trunc('month', COALESCE(pa."confirmed_at", pa."created_at") AT TIME ZONE 'Asia/Kolkata')::date AS "month",
  p."branch_id" AS "branch_id",
  p."owner_id" AS "owner_id",
  pa."source"::text AS "source",
  count(*)::int AS "lines"
FROM "placement_allocations" pa
JOIN "placements" p ON p."id" = pa."placement_id"
WHERE pa."status" IN ('CONFIRMED', 'COMPLETED') AND p."deleted_at" IS NULL
GROUP BY 1, 2, 3, 4;

-- Vendor x route x vehicle type x branch per month (US-M20-04). Rates come from completed placements only
-- (rate_history, own fleet excluded: the same basis as /rates/benchmark); quotes given and won come from quotes.
CREATE VIEW "v_vendor_rate_monthly" AS
SELECT
  date_trunc('month', rh."placed_at" AT TIME ZONE 'Asia/Kolkata')::date AS "month",
  rh."vendor_id" AS "vendor_id",
  rh."route_id" AS "route_id",
  rh."vehicle_type_id" AS "vehicle_type_id",
  rh."branch_id" AS "branch_id",
  count(*)::int AS "lines",
  sum(rh."qty")::int AS "trips",
  sum(rh."rate_paise")::bigint AS "rate_sum_paise",
  min(rh."rate_paise")::bigint AS "min_rate_paise",
  (array_agg(rh."placed_at" ORDER BY rh."rate_paise" ASC, rh."placed_at" DESC))[1] AS "min_rate_at",
  max(rh."placed_at") AS "last_at",
  (array_agg(rh."rate_paise" ORDER BY rh."placed_at" DESC, rh."id"))[1]::bigint AS "last_rate_paise"
FROM "rate_history" rh
WHERE rh."vendor_id" IS NOT NULL AND NOT rh."is_internal"
GROUP BY 1, 2, 3, 4, 5;

CREATE VIEW "v_vendor_quote_monthly" AS
SELECT
  date_trunc('month', k."received_at" AT TIME ZONE 'Asia/Kolkata')::date AS "month",
  k."vendor_id" AS "vendor_id",
  k."route_id" AS "route_id",
  k."vehicle_type_id" AS "vehicle_type_id",
  k."branch_id" AS "branch_id",
  count(*)::int AS "quotes",
  count(*) FILTER (WHERE k."status" = 'SELECTED')::int AS "wins"
FROM (
  SELECT q."received_at", q."vendor_id", q."status",
         COALESCE(el."route_id", p."route_id") AS "route_id",
         COALESCE(q."vehicle_type_id", el."vehicle_type_id", p."vehicle_type_id") AS "vehicle_type_id",
         COALESCE(en."branch_id", p."branch_id") AS "branch_id"
  FROM "quotes" q
  LEFT JOIN "enquiry_lines" el ON el."id" = q."enquiry_line_id"
  LEFT JOIN "placements" p ON p."id" = q."placement_id"
  LEFT JOIN "enquiries" en ON en."id" = q."enquiry_id"
  WHERE q."status" <> 'WITHDRAWN'
) k
WHERE k."route_id" IS NOT NULL AND k."vehicle_type_id" IS NOT NULL AND k."branch_id" IS NOT NULL
GROUP BY 1, 2, 3, 4, 5;

CREATE VIEW "v_vendor_route_monthly" AS
SELECT
  COALESCE(r."month", q."month") AS "month",
  COALESCE(r."vendor_id", q."vendor_id") AS "vendor_id",
  COALESCE(r."route_id", q."route_id") AS "route_id",
  COALESCE(r."vehicle_type_id", q."vehicle_type_id") AS "vehicle_type_id",
  COALESCE(r."branch_id", q."branch_id") AS "branch_id",
  COALESCE(r."lines", 0)::int AS "lines",
  COALESCE(r."trips", 0)::int AS "trips",
  COALESCE(r."rate_sum_paise", 0)::bigint AS "rate_sum_paise",
  r."min_rate_paise" AS "min_rate_paise",
  r."min_rate_at" AS "min_rate_at",
  r."last_at" AS "last_at",
  r."last_rate_paise" AS "last_rate_paise",
  COALESCE(q."quotes", 0)::int AS "quotes",
  COALESCE(q."wins", 0)::int AS "wins"
FROM "v_vendor_rate_monthly" r
FULL JOIN "v_vendor_quote_monthly" q
  ON q."month" = r."month" AND q."vendor_id" = r."vendor_id" AND q."route_id" = r."route_id"
 AND q."vehicle_type_id" = r."vehicle_type_id" AND q."branch_id" = r."branch_id";

-- ---------------------------------------------------------------------------------------------------------------
-- Materialized views (refreshed every 15 minutes by the `analytics` BullMQ job; CONCURRENTLY needs the unique indexes)
CREATE MATERIALIZED VIEW "mv_funnel_enquiry_daily" AS SELECT * FROM "v_funnel_enquiry_daily";
CREATE UNIQUE INDEX "mv_funnel_enquiry_daily_uq" ON "mv_funnel_enquiry_daily"("day", "branch_id", "owner_id", "type");
CREATE INDEX "mv_funnel_enquiry_daily_branch_idx" ON "mv_funnel_enquiry_daily"("branch_id", "day");

CREATE MATERIALIZED VIEW "mv_funnel_placement_daily" AS SELECT * FROM "v_funnel_placement_daily";
CREATE UNIQUE INDEX "mv_funnel_placement_daily_uq" ON "mv_funnel_placement_daily"("day", "branch_id", "owner_id");
CREATE INDEX "mv_funnel_placement_daily_branch_idx" ON "mv_funnel_placement_daily"("branch_id", "day");

CREATE MATERIALIZED VIEW "mv_loss_monthly" AS SELECT * FROM "v_loss_monthly";
CREATE UNIQUE INDEX "mv_loss_monthly_uq" ON "mv_loss_monthly"("kind", "month", "branch_id", "owner_id", "client_id", "reason_id");

CREATE MATERIALIZED VIEW "mv_vehicle_source_monthly" AS SELECT * FROM "v_vehicle_source_monthly";
CREATE UNIQUE INDEX "mv_vehicle_source_monthly_uq" ON "mv_vehicle_source_monthly"("month", "branch_id", "owner_id", "source");

CREATE MATERIALIZED VIEW "mv_vendor_route_monthly" AS SELECT * FROM "v_vendor_route_monthly";
CREATE UNIQUE INDEX "mv_vendor_route_monthly_uq" ON "mv_vendor_route_monthly"("month", "vendor_id", "route_id", "vehicle_type_id", "branch_id");
CREATE INDEX "mv_vendor_route_monthly_route_idx" ON "mv_vendor_route_monthly"("route_id", "vehicle_type_id", "month");
