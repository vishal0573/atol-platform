-- Queue timing of the `broadcast-burst` scenario (placements remarked 'k6-burst'). Run with psql against the load database.
WITH p AS (SELECT id, posted_at FROM placements WHERE remarks = 'k6-burst' AND posted_at IS NOT NULL),
m AS (
  SELECT m.* FROM messages m WHERE m.entity_type = 'Placement' AND m.entity_id IN (SELECT id FROM p)
)
SELECT (SELECT count(*) FROM p)                                                       AS placements,
       count(*)                                                                       AS messages,
       count(*) FILTER (WHERE status IN ('SENT','DELIVERED','READ'))                  AS sent_or_better,
       count(*) FILTER (WHERE status IN ('QUEUED','FAILED'))                          AS still_queued_or_failed,
       round(extract(epoch FROM (min(sent_at) - (SELECT min(posted_at) FROM p)))::numeric, 2) AS first_message_out_s,
       round(extract(epoch FROM (max(sent_at) - (SELECT min(posted_at) FROM p)))::numeric, 2) AS last_message_out_s
FROM m;
