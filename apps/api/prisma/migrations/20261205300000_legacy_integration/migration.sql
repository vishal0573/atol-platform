-- Phase 3 legacy integration (ATOL-624..627, ADR-009): tokens stored hashed and encrypted, sync log bookkeeping,
-- access log of every legacy call, external id mapping.

-- placement tokens: the token itself is no longer stored in plain text
DROP INDEX IF EXISTS "placement_tokens_token_key";
ALTER TABLE "placement_tokens" ALTER COLUMN "token" DROP NOT NULL;
ALTER TABLE "placement_tokens" ALTER COLUMN "token" TYPE VARCHAR(40);
ALTER TABLE "placement_tokens" ADD COLUMN "token_hash" VARCHAR(64);
ALTER TABLE "placement_tokens" ADD COLUMN "token_enc" TEXT;
ALTER TABLE "placement_tokens" ADD COLUMN "use_count" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "placement_tokens" ADD COLUMN "max_uses" INTEGER NOT NULL DEFAULT 1;
CREATE UNIQUE INDEX "placement_tokens_token_hash_key" ON "placement_tokens"("token_hash");

-- sync status values for a run in progress and a run waiting for its next attempt
ALTER TYPE "SyncStatus" ADD VALUE IF NOT EXISTS 'RUNNING';
ALTER TYPE "SyncStatus" ADD VALUE IF NOT EXISTS 'RETRYING';

ALTER TABLE "legacy_sync_logs" ADD COLUMN "trigger" VARCHAR(16) NOT NULL DEFAULT 'SCHEDULE';
ALTER TABLE "legacy_sync_logs" ADD COLUMN "attempt" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "legacy_sync_logs" ADD COLUMN "max_attempts" INTEGER NOT NULL DEFAULT 4;
ALTER TABLE "legacy_sync_logs" ADD COLUMN "retry_of_id" UUID;
ALTER TABLE "legacy_sync_logs" ADD COLUMN "run_key" VARCHAR(120);
ALTER TABLE "legacy_sync_logs" ADD COLUMN "errors" JSONB;
ALTER TABLE "legacy_sync_logs" ADD COLUMN "next_retry_at" TIMESTAMPTZ(3);
CREATE UNIQUE INDEX "legacy_sync_logs_run_key_key" ON "legacy_sync_logs"("run_key");
CREATE INDEX "legacy_sync_logs_status_started_at_idx" ON "legacy_sync_logs"("status", "started_at" DESC);

CREATE TABLE "legacy_access_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "kind" VARCHAR(20) NOT NULL,
    "outcome" VARCHAR(10) NOT NULL,
    "reason" VARCHAR(40),
    "ip" VARCHAR(45),
    "token_hint" VARCHAR(8),
    "placement_id" UUID,
    "request_id" VARCHAR(40),
    CONSTRAINT "legacy_access_logs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "legacy_access_logs_at_idx" ON "legacy_access_logs"("at" DESC);
CREATE INDEX "legacy_access_logs_outcome_at_idx" ON "legacy_access_logs"("outcome", "at" DESC);

CREATE TABLE "legacy_external_refs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "entity" VARCHAR(20) NOT NULL,
    "external_id" VARCHAR(80) NOT NULL,
    "local_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "legacy_external_refs_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "legacy_external_refs_entity_external_id_key" ON "legacy_external_refs"("entity", "external_id");
CREATE INDEX "legacy_external_refs_entity_local_id_idx" ON "legacy_external_refs"("entity", "local_id");
