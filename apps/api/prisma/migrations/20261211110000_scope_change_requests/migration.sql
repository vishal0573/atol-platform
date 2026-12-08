-- US-M16-10: requests for new scope outside the signed agreement. Separate from approval-gated edits.
CREATE TYPE "ScopeRequestStatus" AS ENUM ('OPEN', 'CLOSED');

CREATE TABLE "scope_change_requests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "number" SERIAL NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "description" TEXT NOT NULL,
    "status" "ScopeRequestStatus" NOT NULL DEFAULT 'OPEN',
    "requester_id" UUID NOT NULL,
    "requester_name" VARCHAR(100) NOT NULL,
    "closed_at" TIMESTAMPTZ(3),
    "closed_by_id" UUID,
    "close_note" VARCHAR(300),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "scope_change_requests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "scope_change_requests_number_key" ON "scope_change_requests"("number");
CREATE INDEX "scope_change_requests_status_created_at_idx" ON "scope_change_requests"("status", "created_at");
