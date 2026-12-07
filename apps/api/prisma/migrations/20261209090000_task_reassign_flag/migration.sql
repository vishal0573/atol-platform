-- ATOL-413: open tasks of a deactivated assignee wait for a manager to reassign them
ALTER TABLE "tasks" ADD COLUMN "reassign_flagged_at" TIMESTAMPTZ(3);
CREATE INDEX "tasks_reassign_flagged_at_idx" ON "tasks"("reassign_flagged_at");
