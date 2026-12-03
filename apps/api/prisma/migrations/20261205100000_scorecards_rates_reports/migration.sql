-- Sprint 6 analytics: historical rate import (ATOL-633), client feedback requests (ATOL-615),
-- scheduled report runs (ATOL-607) and trend alerts (ATOL-610).

-- Imported history has no placement behind it
ALTER TABLE "rate_history" ALTER COLUMN "placement_id" DROP NOT NULL;
ALTER TABLE "rate_history" ADD COLUMN "is_imported" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "rate_history" ADD COLUMN "import_batch_id" UUID;
CREATE INDEX "rate_history_import_batch_id_idx" ON "rate_history"("import_batch_id");

-- Client feedback: one-time rating links
ALTER TABLE "client_feedbacks" ADD COLUMN "request_id" UUID;
CREATE UNIQUE INDEX "client_feedbacks_request_id_key" ON "client_feedbacks"("request_id");

CREATE TABLE "feedback_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "placement_id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "status" VARCHAR(10) NOT NULL DEFAULT 'PENDING',
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "received_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,
    CONSTRAINT "feedback_requests_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "feedback_requests_token_hash_key" ON "feedback_requests"("token_hash");
CREATE INDEX "feedback_requests_placement_id_idx" ON "feedback_requests"("placement_id");
CREATE INDEX "feedback_requests_client_id_created_at_idx" ON "feedback_requests"("client_id", "created_at");
ALTER TABLE "feedback_requests" ADD CONSTRAINT "feedback_requests_placement_id_fkey" FOREIGN KEY ("placement_id") REFERENCES "placements"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "feedback_requests" ADD CONSTRAINT "feedback_requests_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "client_feedbacks" ADD CONSTRAINT "client_feedbacks_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "feedback_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "client_feedbacks" ADD CONSTRAINT "client_feedbacks_rating_check" CHECK ("rating" BETWEEN 1 AND 5);

-- Scheduled reports: a name and the run log
ALTER TABLE "report_schedules" ADD COLUMN "name" VARCHAR(120) NOT NULL DEFAULT '';

CREATE TABLE "report_runs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "schedule_id" UUID NOT NULL,
    "slot" VARCHAR(60) NOT NULL,
    "status" VARCHAR(10) NOT NULL DEFAULT 'RUNNING',
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(3),
    "recipients_total" INTEGER NOT NULL DEFAULT 0,
    "sent" INTEGER NOT NULL DEFAULT 0,
    "skipped" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "detail" JSONB NOT NULL DEFAULT '[]',
    CONSTRAINT "report_runs_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "report_runs_schedule_id_slot_key" ON "report_runs"("schedule_id", "slot");
ALTER TABLE "report_runs" ADD CONSTRAINT "report_runs_schedule_id_fkey" FOREIGN KEY ("schedule_id") REFERENCES "report_schedules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Trend alerts
CREATE TABLE "trend_alerts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "route_id" UUID NOT NULL,
    "vehicle_type_id" UUID NOT NULL,
    "day" DATE NOT NULL,
    "direction" VARCHAR(4) NOT NULL,
    "change_pct" DECIMAL(7,1) NOT NULL,
    "threshold_pct" DECIMAL(5,1) NOT NULL,
    "current_avg_paise" BIGINT NOT NULL,
    "baseline_avg_paise" BIGINT NOT NULL,
    "current_n" INTEGER NOT NULL,
    "baseline_n" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "trend_alerts_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "trend_alerts_route_id_vehicle_type_id_day_key" ON "trend_alerts"("route_id", "vehicle_type_id", "day");
CREATE INDEX "trend_alerts_day_idx" ON "trend_alerts"("day");
ALTER TABLE "trend_alerts" ADD CONSTRAINT "trend_alerts_route_id_fkey" FOREIGN KEY ("route_id") REFERENCES "routes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "trend_alerts" ADD CONSTRAINT "trend_alerts_vehicle_type_id_fkey" FOREIGN KEY ("vehicle_type_id") REFERENCES "vehicle_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Extra index for the rate analysis, heatmap and trend queries (route, month) on the branch scope
CREATE INDEX "rate_history_branch_id_placed_at_idx" ON "rate_history"("branch_id", "placed_at" DESC);
