-- Seed 03: slots from 10 days ago to 14 days ahead, working days only.
-- Dates are relative to the day the seed runs, so the demo always looks current.
-- Tehran time. Hours are a placeholder until Mari decides (docs/clinic-profile.md):
--   Saturday–Wednesday 09:00–17:00, lunch 13:00–14:00
--   Thursday 09:00–13:00 (half day)
--   Friday closed
--
-- Surgeons, full day: 30-minute normal slots 09:00–13:00 and 15:00–17:00,
--                     2 urgent slots (14:00, 14:30) held for P2 until 12:00.
-- Surgeons, Thursday: normal 09:00–12:00, urgent 12:00 and 12:30 held until 11:00.
-- Physio: 45-minute slots 09:00–12:45, and 14:00–17:00 on full days.
-- A 30-minute slot also holds 15- and 20-minute appointment types.

WITH days AS (
  SELECT d::date AS day,
         CASE WHEN extract(isodow FROM d) = 4 THEN 'half' ELSE 'full' END AS day_type
  FROM generate_series(
         (now() AT TIME ZONE 'Asia/Tehran')::date - 10,
         (now() AT TIME ZONE 'Asia/Tehran')::date + 14,
         interval '1 day') AS d
  WHERE extract(isodow FROM d) <> 5          -- Friday closed
),
surgeon_times(day_type, t, kind) AS (
  SELECT 'full', t::time, 'normal' FROM generate_series(timestamp '2000-01-01 09:00', timestamp '2000-01-01 12:30', interval '30 min') AS t
  UNION ALL
  SELECT 'full', t::time, 'normal' FROM generate_series(timestamp '2000-01-01 15:00', timestamp '2000-01-01 16:30', interval '30 min') AS t
  UNION ALL
  VALUES ('full', time '14:00', 'urgent'), ('full', time '14:30', 'urgent')
  UNION ALL
  SELECT 'half', t::time, 'normal' FROM generate_series(timestamp '2000-01-01 09:00', timestamp '2000-01-01 11:30', interval '30 min') AS t
  UNION ALL
  VALUES ('half', time '12:00', 'urgent'), ('half', time '12:30', 'urgent')
),
physio_times(day_type, t) AS (
  SELECT dt, t::time
  FROM generate_series(timestamp '2000-01-01 09:00', timestamp '2000-01-01 12:00', interval '45 min') AS t,
       (VALUES ('full'), ('half')) AS x(dt)
  UNION ALL
  SELECT 'full', t::time FROM generate_series(timestamp '2000-01-01 14:00', timestamp '2000-01-01 16:15', interval '45 min') AS t
)
INSERT INTO slots (provider_id, starts_at, minutes, kind, release_at)
SELECT s.id,
       (d.day + st.t) AT TIME ZONE 'Asia/Tehran',
       30,
       st.kind,
       CASE WHEN st.kind = 'urgent' THEN
         (d.day + CASE d.day_type WHEN 'half' THEN time '11:00' ELSE time '12:00' END) AT TIME ZONE 'Asia/Tehran'
       END
FROM days d
JOIN surgeon_times st ON st.day_type = d.day_type
JOIN staff s ON s.role = 'surgeon'
UNION ALL
SELECT s.id,
       (d.day + pt.t) AT TIME ZONE 'Asia/Tehran',
       45,
       'normal',
       NULL
FROM days d
JOIN physio_times pt ON pt.day_type = d.day_type
JOIN staff s ON s.role = 'physio';
