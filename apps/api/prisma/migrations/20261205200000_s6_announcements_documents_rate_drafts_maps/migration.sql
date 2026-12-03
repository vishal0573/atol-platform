-- Sprint 6 (ATOL-614, 616, 620, 623, 629): announcements, help tours, document store, WhatsApp rate drafts, one-time quote links, maps cost log.
-- Soft references (uuid + index, no foreign key) are used for columns that point at other modules' rows.

-- CreateEnum
CREATE TYPE "AnnouncementStatus" AS ENUM ('SCHEDULED', 'PUBLISHED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "QuoteDraftStatus" AS ENUM ('DRAFT', 'CONFIRMED', 'DISMISSED', 'SUPERSEDED');

-- AlterTable
ALTER TABLE "announcements" ADD COLUMN     "attachment_file_id" UUID,
ADD COLUMN     "branch_id" UUID,
ADD COLUMN     "published_at" TIMESTAMPTZ(3),
ADD COLUMN     "recipient_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "send_whatsapp" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "status" "AnnouncementStatus" NOT NULL DEFAULT 'PUBLISHED',
ADD COLUMN     "withdrawn_at" TIMESTAMPTZ(3);

-- Existing rows were published when they were created
UPDATE "announcements" SET "published_at" = "publish_at" WHERE "published_at" IS NULL;

-- AlterTable
ALTER TABLE "follow_ups" ADD COLUMN     "completed_at" TIMESTAMPTZ(3),
ADD COLUMN     "overdue_notified_at" TIMESTAMPTZ(3),
ADD COLUMN     "reminded_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "quote_tokens" ADD COLUMN     "outcome" VARCHAR(10),
ADD COLUMN     "quote_id" UUID;

-- CreateTable
CREATE TABLE "announcement_recipients" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "announcement_id" UUID NOT NULL,
    "recipient_key" VARCHAR(60) NOT NULL,
    "user_id" UUID,
    "vendor_id" UUID,
    "vendor_contact_id" UUID,
    "branch_id" UUID,
    "message_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "announcement_recipients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "help_tours" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(60) NOT NULL,
    "app" VARCHAR(20) NOT NULL,
    "role_key" VARCHAR(40) NOT NULL DEFAULT 'all',
    "version" INTEGER NOT NULL DEFAULT 1,
    "steps" JSONB NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "help_tours_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_help_states" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "tour_code" VARCHAR(60) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" VARCHAR(10) NOT NULL,
    "seen_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "user_help_states_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "file_id" UUID NOT NULL,
    "doc_type" VARCHAR(20) NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "vendor_id" UUID,
    "client_id" UUID,
    "branch_id" UUID,
    "owner_employee_id" UUID,
    "uploaded_by_id" UUID,
    "expires_on" DATE,
    "expiry_notified_at" TIMESTAMPTZ(3),
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quote_drafts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "wa_message_id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "placement_id" UUID,
    "enquiry_id" UUID,
    "enquiry_line_id" UUID,
    "branch_id" UUID,
    "vehicle_type_id" UUID,
    "rate_paise" BIGINT NOT NULL,
    "qty_available" INTEGER,
    "availability" "Availability",
    "remarks" VARCHAR(300),
    "method" VARCHAR(6) NOT NULL,
    "confidence" DECIMAL(3,2) NOT NULL,
    "candidates" JSONB,
    "outlier" JSONB,
    "is_outlier" BOOLEAN NOT NULL DEFAULT false,
    "status" "QuoteDraftStatus" NOT NULL DEFAULT 'DRAFT',
    "quote_id" UUID,
    "ai_request_id" UUID,
    "decided_by_id" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "quote_drafts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maps_api_calls" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "kind" VARCHAR(12) NOT NULL,
    "route_id" UUID,
    "elements" INTEGER NOT NULL DEFAULT 1,
    "cost_paise" INTEGER NOT NULL DEFAULT 0,
    "status" VARCHAR(10) NOT NULL,
    "error" VARCHAR(200),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "maps_api_calls_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "announcements_status_publish_at_idx" ON "announcements"("status", "publish_at");

-- CreateIndex
CREATE INDEX "announcements_branch_id_idx" ON "announcements"("branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "announcement_recipients_announcement_id_recipient_key_key" ON "announcement_recipients"("announcement_id", "recipient_key");

-- CreateIndex
CREATE INDEX "announcement_recipients_user_id_announcement_id_idx" ON "announcement_recipients"("user_id", "announcement_id");

-- CreateIndex
CREATE INDEX "announcement_recipients_announcement_id_branch_id_idx" ON "announcement_recipients"("announcement_id", "branch_id");

-- CreateIndex
CREATE UNIQUE INDEX "help_tours_code_key" ON "help_tours"("code");

-- CreateIndex
CREATE INDEX "help_tours_app_role_key_idx" ON "help_tours"("app", "role_key");

-- CreateIndex
CREATE UNIQUE INDEX "user_help_states_user_id_tour_code_key" ON "user_help_states"("user_id", "tour_code");

-- CreateIndex
CREATE UNIQUE INDEX "documents_file_id_key" ON "documents"("file_id");

-- CreateIndex
CREATE INDEX "documents_vendor_id_doc_type_idx" ON "documents"("vendor_id", "doc_type");

-- CreateIndex
CREATE INDEX "documents_client_id_doc_type_idx" ON "documents"("client_id", "doc_type");

-- CreateIndex
CREATE INDEX "documents_branch_id_created_at_idx" ON "documents"("branch_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "documents_expires_on_idx" ON "documents"("expires_on");

-- CreateIndex
CREATE UNIQUE INDEX "quote_drafts_wa_message_id_key" ON "quote_drafts"("wa_message_id");

-- CreateIndex
CREATE INDEX "quote_drafts_status_created_at_idx" ON "quote_drafts"("status", "created_at" DESC);

-- CreateIndex
CREATE INDEX "quote_drafts_vendor_id_idx" ON "quote_drafts"("vendor_id");

-- CreateIndex
CREATE INDEX "quote_drafts_branch_id_status_idx" ON "quote_drafts"("branch_id", "status");

-- CreateIndex
CREATE INDEX "maps_api_calls_created_at_idx" ON "maps_api_calls"("created_at");

-- CreateIndex
CREATE INDEX "maps_api_calls_route_id_idx" ON "maps_api_calls"("route_id");

-- AddForeignKey
ALTER TABLE "announcement_recipients" ADD CONSTRAINT "announcement_recipients_announcement_id_fkey" FOREIGN KEY ("announcement_id") REFERENCES "announcements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "file_objects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
