-- Migration 001 (panel v2, stage 1): safety fixes. Adds columns and replaces the queue view. Deletes nothing.
-- Run once on a database loaded before 2026-12-12. Safe to run twice.
-- Same changes are already in schema.sql for new databases.

ALTER TABLE requests     ADD COLUMN IF NOT EXISTS unreachable_at timestamptz;
ALTER TABLE callbacks    ADD COLUMN IF NOT EXISTS attempts int NOT NULL DEFAULT 0;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS replaces_id uuid REFERENCES appointments(id);

CREATE OR REPLACE VIEW queue AS
SELECT r.id, r.priority, r.type, r.status, r.summary, r.red_flags, r.flags,
       r.original_priority, r.priority_change_reason, r.created_at,
       now() - r.created_at AS waiting,
       p.id AS patient_id, p.first_name, p.last_name, p.phone,
       e.channel,
       s.name AS assigned_to_name,
       coalesce(d.downgrades_90d, 0) AS patient_downgrades_90d,
       (
         ((r.priority = 'P1' AND r.created_at < now() - interval '5 minutes')
           OR (r.priority = 'P2' AND r.created_at < now() - interval '1 hour'))
         AND NOT EXISTS (SELECT 1 FROM appointments a WHERE a.request_id = r.id AND a.status IN ('proposed','confirmed'))
         AND NOT EXISTS (SELECT 1 FROM callbacks c WHERE c.request_id = r.id AND c.status = 'done')
       ) AS overdue,
       r.unreachable_at
FROM requests r
JOIN events e ON e.id = r.event_id
LEFT JOIN patients p ON p.id = r.patient_id
LEFT JOIN staff s ON s.id = r.assigned_to
LEFT JOIN patient_downgrades d ON d.patient_id = r.patient_id
WHERE r.status <> 'done'
ORDER BY r.priority, r.created_at;
