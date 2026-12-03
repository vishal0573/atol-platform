-- ATOL-501..505, 510..512, 524: email management and AI assistance (see docs/process/07-decision-log.md D-39 onwards)
-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- CreateEnum
CREATE TYPE "EmailAccountStatus" AS ENUM ('CONNECTED', 'RECONNECT_NEEDED', 'DISCONNECTED');

-- AlterTable
ALTER TABLE "email_accounts" ADD COLUMN     "disconnect_reason" VARCHAR(300),
ADD COLUMN     "disconnected_at" TIMESTAMPTZ(3),
ADD COLUMN     "initial_sync_done" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "restricted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "status" "EmailAccountStatus" NOT NULL DEFAULT 'CONNECTED';

-- AlterTable
ALTER TABLE "email_messages" ADD COLUMN     "ai_draft_body" TEXT,
ADD COLUMN     "auto_generated" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "delivery_status" VARCHAR(20),
ADD COLUMN     "send_error" VARCHAR(300),
ADD COLUMN     "sent_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "email_threads" ADD COLUMN     "ai_attempted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "ai_confidence" DOUBLE PRECISION,
ADD COLUMN     "category_by_user" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "closed_at" TIMESTAMPTZ(3),
ADD COLUMN     "deleted_at_source" TIMESTAMPTZ(3),
ADD COLUMN     "escalation_level" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "last_inbound_at" TIMESTAMPTZ(3),
ADD COLUMN     "no_reply_needed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "pause_reason" VARCHAR(200),
ADD COLUMN     "paused" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "paused_at" TIMESTAMPTZ(3),
ADD COLUMN     "paused_total_sec" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "sender_addr" VARCHAR(150),
ADD COLUMN     "sender_name" VARCHAR(150),
ADD COLUMN     "sla_minutes" INTEGER,
ADD COLUMN     "sla_started_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "email_account_access" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "account_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "can_send" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "email_account_access_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_notes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "thread_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "body" VARCHAR(4000) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "email_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_thread_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "thread_id" UUID NOT NULL,
    "type" VARCHAR(30) NOT NULL,
    "actor_id" UUID,
    "data" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_thread_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_scorecard_dailies" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "date" DATE NOT NULL,
    "employee_id" UUID NOT NULL,
    "branch_id" UUID,
    "received" INTEGER NOT NULL DEFAULT 0,
    "replied" INTEGER NOT NULL DEFAULT 0,
    "replied_within_sla" INTEGER NOT NULL DEFAULT 0,
    "unanswered" INTEGER NOT NULL DEFAULT 0,
    "overdue" INTEGER NOT NULL DEFAULT 0,
    "median_first_reply_min" DOUBLE PRECISION,
    "paused_min" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "email_scorecard_dailies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_briefings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "for_date" DATE NOT NULL,
    "language" VARCHAR(2) NOT NULL,
    "source" VARCHAR(10) NOT NULL,
    "content" JSONB NOT NULL,
    "ai_request_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "ai_briefings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "email_account_access_employee_id_idx" ON "email_account_access"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "email_account_access_account_id_employee_id_key" ON "email_account_access"("account_id", "employee_id");

-- CreateIndex
CREATE INDEX "email_notes_thread_id_created_at_idx" ON "email_notes"("thread_id", "created_at");

-- CreateIndex
CREATE INDEX "email_notes_author_id_idx" ON "email_notes"("author_id");

-- CreateIndex
CREATE INDEX "email_thread_events_thread_id_created_at_idx" ON "email_thread_events"("thread_id", "created_at");

-- CreateIndex
CREATE INDEX "email_scorecard_dailies_branch_id_date_idx" ON "email_scorecard_dailies"("branch_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "email_scorecard_dailies_date_employee_id_key" ON "email_scorecard_dailies"("date", "employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "ai_briefings_user_id_for_date_key" ON "ai_briefings"("user_id", "for_date");

-- CreateIndex
CREATE INDEX "email_threads_account_id_status_last_message_at_idx" ON "email_threads"("account_id", "status", "last_message_at" DESC);

-- CreateIndex
CREATE INDEX "email_threads_overdue_status_idx" ON "email_threads"("overdue", "status");

-- CreateIndex
CREATE INDEX "email_threads_sender_addr_idx" ON "email_threads"("sender_addr");

-- AddForeignKey
ALTER TABLE "email_account_access" ADD CONSTRAINT "email_account_access_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "email_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_account_access" ADD CONSTRAINT "email_account_access_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_notes" ADD CONSTRAINT "email_notes_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "email_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_notes" ADD CONSTRAINT "email_notes_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_thread_events" ADD CONSTRAINT "email_thread_events_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "email_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_scorecard_dailies" ADD CONSTRAINT "email_scorecard_dailies_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_briefings" ADD CONSTRAINT "ai_briefings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Typo-tolerant thread search (US-M18-08): trigram indexes on subject and message text
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX "email_threads_subject_trgm_idx" ON "email_threads" USING gin ("subject" gin_trgm_ops);
CREATE INDEX "email_messages_body_text_trgm_idx" ON "email_messages" USING gin ("body_text" gin_trgm_ops);
