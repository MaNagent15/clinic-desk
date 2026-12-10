-- Seed 03: slots from 10 days ago to 14 days ahead, weekdays only.
-- Dates are relative to the day the seed runs, so the demo always looks current.
-- Clinic hours 08:00–17:00 Toronto time, lunch 12:00–13:00.
--
-- Surgeons: 30-minute normal slots 08:00–12:00 and 14:00–17:00,
--           2 urgent slots (13:00, 13:30) held for P2 until 12:00 that day.
-- Physio:   45-minute slots 08:00–11:45 and 13:00–16:45.
-- A 30-minute slot also holds 15- and 20-minute appointment types.

WITH days AS (
  SELECT d::date AS day
  FROM generate_series(
         (now() AT TIME ZONE 'America/Toronto')::date - 10,
         (now() AT TIME ZONE 'America/Toronto')::date + 14,
         interval '1 day') AS d
  WHERE extract(isodow FROM d) < 6
),
surgeon_times(t, kind) AS (
  SELECT t::time, 'normal' FROM generate_series(timestamp '2000-01-01 08:00', timestamp '2000-01-01 11:30', interval '30 min') AS t
  UNION ALL
  SELECT t::time, 'normal' FROM generate_series(timestamp '2000-01-01 14:00', timestamp '2000-01-01 16:30', interval '30 min') AS t
  UNION ALL
  VALUES (time '13:00', 'urgent'), (time '13:30', 'urgent')
),
physio_times(t) AS (
  SELECT t::time FROM generate_series(timestamp '2000-01-01 08:00', timestamp '2000-01-01 11:00', interval '45 min') AS t
  UNION ALL
  SELECT t::time FROM generate_series(timestamp '2000-01-01 13:00', timestamp '2000-01-01 16:00', interval '45 min') AS t
)
INSERT INTO slots (provider_id, starts_at, minutes, kind, release_at)
SELECT s.id,
       (d.day + st.t) AT TIME ZONE 'America/Toronto',
       30,
       st.kind,
       CASE WHEN st.kind = 'urgent' THEN (d.day + time '12:00') AT TIME ZONE 'America/Toronto' END
FROM days d
CROSS JOIN surgeon_times st
JOIN staff s ON s.role = 'surgeon'
UNION ALL
SELECT s.id,
       (d.day + pt.t) AT TIME ZONE 'America/Toronto',
       45,
       'normal',
       NULL
FROM days d
CROSS JOIN physio_times pt
JOIN staff s ON s.role = 'physio';
