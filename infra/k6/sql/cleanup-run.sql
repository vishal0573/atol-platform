-- Removes what a k6 run created (placements remarked 'k6' / 'k6-burst', their tasks, recipients and messages) so the next run
-- starts from the same data. LOAD DATABASE ONLY. Afterwards flush the load Redis logical DBs (`redis-cli -n 5 flushdb; -n 6 flushdb`)
-- while the API and worker are stopped, then restart them.
BEGIN;
CREATE TEMP TABLE k6p AS SELECT id FROM placements WHERE remarks LIKE 'k6%';
DELETE FROM task_escalations WHERE task_id IN (SELECT id FROM tasks WHERE placement_id IN (SELECT id FROM k6p));
DELETE FROM task_events WHERE task_id IN (SELECT id FROM tasks WHERE placement_id IN (SELECT id FROM k6p));
DELETE FROM tasks WHERE placement_id IN (SELECT id FROM k6p);
DELETE FROM messages WHERE entity_type = 'Placement' AND entity_id IN (SELECT id FROM k6p);
DELETE FROM notifications WHERE entity_type = 'Placement' AND entity_id IN (SELECT id FROM k6p);
DELETE FROM quotes WHERE placement_id IN (SELECT id FROM k6p);
DELETE FROM placements WHERE id IN (SELECT id FROM k6p);
-- quotes made on the open requirements by the partner scenarios are reset by `db:seed-load -- --prepare`
UPDATE messages SET status = 'SENT', sent_at = now() WHERE status = 'QUEUED' AND created_at > now() - interval '1 day';
COMMIT;
