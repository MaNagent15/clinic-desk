-- Migration 004 (2026-12-16): Persian display names for staff, procedures and care-plan stages,
-- the Instagram username in the queue view (so Instagram senders are not shown as "unknown"),
-- and the Persian provider name in the free_slots view (shown next to slot proposals).
-- Adds columns and fills them; deletes nothing; safe to run twice. schema.sql and seed/01_setup.sql already have it.
-- The English names stay in name / stage: the phone tools and the scheduler look staff up by them.

ALTER TABLE staff           ADD COLUMN IF NOT EXISTS name_fa text;
ALTER TABLE procedures      ADD COLUMN IF NOT EXISTS name_fa text;
ALTER TABLE care_plan_steps ADD COLUMN IF NOT EXISTS stage_fa text;

UPDATE staff s SET name_fa = v.fa FROM (VALUES
  ('Dr. A. Rahimi',  'دکتر ا. رحیمی'),
  ('Dr. L. Sadeghi', 'دکتر ل. صادقی'),
  ('Dr. A. Mehrvar', 'دکتر ا. مهرور'),
  ('N. Bahrami',     'ن. بهرامی'),
  ('S. Javadi',      'س. جوادی'),
  ('M. Tavakoli',    'م. توکلی')
) AS v(en, fa) WHERE s.name = v.en AND s.name_fa IS NULL;

UPDATE procedures p SET name_fa = v.fa FROM (VALUES
  ('acl_reconstruction',     'بازسازی رباط صلیبی (ACL)'),
  ('total_knee_replacement', 'تعویض کامل مفصل زانو'),
  ('rotator_cuff_repair',    'ترمیم روتاتور کاف شانه'),
  ('hallux_valgus',          'اصلاح هالوکس والگوس')
) AS v(id, fa) WHERE p.id = v.id AND p.name_fa IS NULL;

UPDATE care_plan_steps c SET stage_fa = v.fa FROM (VALUES
  ('First day home',      'اولین روز در خانه'),
  ('Early recovery',      'روزهای اول بهبود'),
  ('First week',          'هفته‌ی اول'),
  ('Stitches and physio', 'بخیه و فیزیوتراپی'),
  ('One month',           'یک ماه بعد')
) AS v(en, fa) WHERE c.stage = v.en AND c.stage_fa IS NULL;

CREATE OR REPLACE VIEW queue AS
SELECT r.id, r.priority, r.type, r.status, r.summary, r.red_flags, r.flags,
       r.original_priority, r.priority_change_reason, r.created_at,
       now() - r.created_at AS waiting,
       p.id AS patient_id, p.first_name, p.last_name, p.phone,
       e.channel,
       coalesce(s.name_fa, s.name) AS assigned_to_name,
       coalesce(d.downgrades_90d, 0) AS patient_downgrades_90d,
       (
         ((r.priority = 'P1' AND r.created_at < now() - interval '5 minutes')
           OR (r.priority = 'P2' AND r.created_at < now() - interval '1 hour'))
         AND NOT EXISTS (SELECT 1 FROM appointments a WHERE a.request_id = r.id AND a.status IN ('proposed','confirmed'))
         AND NOT EXISTS (SELECT 1 FROM callbacks c WHERE c.request_id = r.id AND c.status = 'done')
       ) AS overdue,
       r.unreachable_at,
       p.instagram_username
FROM requests r
JOIN events e ON e.id = r.event_id
LEFT JOIN patients p ON p.id = r.patient_id
LEFT JOIN staff s ON s.id = r.assigned_to
LEFT JOIN patient_downgrades d ON d.patient_id = r.patient_id
WHERE r.status <> 'done'
ORDER BY r.priority, r.created_at;

CREATE OR REPLACE VIEW free_slots AS
SELECT sl.id, sl.provider_id, st.name AS provider, st.role, st.areas,
       sl.starts_at, sl.minutes, sl.kind, sl.release_at,
       coalesce(st.name_fa, st.name) AS provider_fa
FROM slots sl
JOIN staff st ON st.id = sl.provider_id
WHERE sl.starts_at > now()
  AND st.active
  AND NOT EXISTS (
    SELECT 1 FROM appointments a
    WHERE a.slot_id = sl.id AND a.status IN ('proposed','confirmed','done','no_show')
  );
