-- D-112: account deletion is a request an administrator completes within 30 days (Play Store requirement).
CREATE TYPE "AccountDeletionStatus" AS ENUM ('REQUESTED', 'CANCELLED', 'COMPLETED', 'REJECTED');

CREATE TABLE "account_deletion_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "status" "AccountDeletionStatus" NOT NULL DEFAULT 'REQUESTED',
    "reason" VARCHAR(500),
    "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMPTZ(3),
    "processed_by_id" UUID,
    "note" VARCHAR(500),

    CONSTRAINT "account_deletion_requests_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "account_deletion_requests_status_requested_at_idx" ON "account_deletion_requests"("status", "requested_at");
CREATE INDEX "account_deletion_requests_user_id_requested_at_idx" ON "account_deletion_requests"("user_id", "requested_at" DESC);

ALTER TABLE "account_deletion_requests" ADD CONSTRAINT "account_deletion_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
