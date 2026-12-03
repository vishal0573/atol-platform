-- Sprint 3 demand (M03/M04): enquiry rate-sent/pause columns, placement overdue + enquiry line link,
-- allocation completion time and gap-free document counters.

-- AlterTable
ALTER TABLE "enquiries" ADD COLUMN     "first_quote_at" TIMESTAMPTZ(3),
ADD COLUMN     "paused_total_sec" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "rate_sent_channel" VARCHAR(20),
ADD COLUMN     "rate_sent_late" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "placement_allocations" ADD COLUMN     "completed_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "placements" ADD COLUMN     "enquiry_line_id" UUID,
ADD COLUMN     "overdue" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "number_counters" (
    "key" VARCHAR(40) NOT NULL,
    "value" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "number_counters_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "placements_enquiry_line_id_idx" ON "placements"("enquiry_line_id");

-- AddForeignKey
ALTER TABLE "placements" ADD CONSTRAINT "placements_enquiry_line_id_fkey" FOREIGN KEY ("enquiry_line_id") REFERENCES "enquiry_lines"("id") ON DELETE SET NULL ON UPDATE CASCADE;
