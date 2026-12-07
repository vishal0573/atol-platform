-- US-M21-04 AC1 (D-93): a vehicle a partner adds waits for ATOL staff to verify it.
-- Existing vehicles stay usable: they are backfilled as verified at their creation time.
-- New rows default to verified; the partner route inserts NULL explicitly.
ALTER TABLE "vehicles" ADD COLUMN "verified_at" TIMESTAMPTZ(3);
ALTER TABLE "vehicles" ADD COLUMN "verified_by_id" UUID;
UPDATE "vehicles" SET "verified_at" = "created_at";
ALTER TABLE "vehicles" ALTER COLUMN "verified_at" SET DEFAULT CURRENT_TIMESTAMP;
