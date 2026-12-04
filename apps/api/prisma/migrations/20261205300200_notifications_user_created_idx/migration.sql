-- ATOL-639 load test: the notification list (ORDER BY created_at DESC LIMIT 25 per user) could not use the
-- (user_id, read_at, created_at) index for ordering and read ~300 heap pages per call at 250k rows.
CREATE INDEX IF NOT EXISTS "notifications_user_id_created_at_idx" ON "notifications"("user_id", "created_at" DESC);
