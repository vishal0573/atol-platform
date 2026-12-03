-- AlterTable
ALTER TABLE "message_templates" ADD COLUMN     "provider_category" VARCHAR(20);

-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "branch_id" UUID;

-- AlterTable
ALTER TABLE "notifications" ADD COLUMN     "body_key" VARCHAR(80),
ADD COLUMN     "deep_link" VARCHAR(200);

-- AlterTable
ALTER TABLE "wa_messages" ADD COLUMN     "meta" JSONB;

-- CreateTable
CREATE TABLE "wa_phone_numbers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "phone_number_id" VARCHAR(30) NOT NULL,
    "display_phone" VARCHAR(25),
    "quality_rating" VARCHAR(10) NOT NULL DEFAULT 'UNKNOWN',
    "messaging_tier" VARCHAR(20),
    "last_event" VARCHAR(40),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "created_by" UUID,

    CONSTRAINT "wa_phone_numbers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "wa_phone_numbers_phone_number_id_key" ON "wa_phone_numbers"("phone_number_id");

-- CreateIndex
CREATE INDEX "messages_branch_id_created_at_idx" ON "messages"("branch_id", "created_at");

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

