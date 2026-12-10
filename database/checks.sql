-- SQL checks for step 1. Run after schema.sql and the seed files.
-- Each check raises an error when it fails. Nothing is changed in the database:
-- the write tests run inside sub-blocks that are rolled back.
-- Success ends with the notice "all checks passed".

DO $$
DECLARE
  n int;
  s uuid;
  p uuid;
BEGIN
  -- Seed size (docs/clinic-profile.md)
  SELECT count(*) INTO n FROM patients;
  IF n <> 20 THEN RAISE EXCEPTION 'expected 20 patients, found %', n; END IF;

  SELECT count(*) INTO n FROM staff WHERE role IN ('surgeon','physio');
  IF n <> 3 THEN RAISE EXCEPTION 'expected 3 providers, found %', n; END IF;

  SELECT count(*) INTO n FROM patient_care WHERE status <> 'completed';
  IF n < 3 THEN RAISE EXCEPTION 'expected some active care plans, found %', n; END IF;

  -- Slots: two weeks ahead, no Fridays, inside clinic hours (Tehran):
  -- Saturday–Wednesday 09:00–17:00, Thursday 09:00–13:00
  SELECT count(DISTINCT (starts_at AT TIME ZONE 'Asia/Tehran')::date) INTO n
  FROM slots WHERE starts_at > now();
  IF n < 9 THEN RAISE EXCEPTION 'expected about two weeks of future slot days, found %', n; END IF;

  SELECT count(*) INTO n FROM slots
  WHERE extract(isodow FROM starts_at AT TIME ZONE 'Asia/Tehran') = 5;
  IF n > 0 THEN RAISE EXCEPTION '% slots on a Friday', n; END IF;

  SELECT count(*) INTO n FROM slots
  WHERE (starts_at AT TIME ZONE 'Asia/Tehran')::time < time '09:00'
     OR (starts_at AT TIME ZONE 'Asia/Tehran')::time + make_interval(mins => minutes)
        > CASE WHEN extract(isodow FROM starts_at AT TIME ZONE 'Asia/Tehran') = 4 THEN time '13:00' ELSE time '17:00' END;
  IF n > 0 THEN RAISE EXCEPTION '% slots outside clinic hours', n; END IF;

  -- No overlapping slots for one provider
  SELECT count(*) INTO n FROM slots a JOIN slots b
    ON a.provider_id = b.provider_id AND a.id < b.id
   AND a.starts_at < b.starts_at + make_interval(mins => b.minutes)
   AND b.starts_at < a.starts_at + make_interval(mins => a.minutes);
  IF n > 0 THEN RAISE EXCEPTION '% overlapping slot pairs', n; END IF;

  -- Urgent slots: 2 per surgeon per day, released at 12:00 (Thursday 11:00)
  SELECT count(*) INTO n FROM (
    SELECT provider_id, (starts_at AT TIME ZONE 'Asia/Tehran')::date
    FROM slots WHERE kind = 'urgent' GROUP BY 1, 2 HAVING count(*) <> 2) x;
  IF n > 0 THEN RAISE EXCEPTION '% surgeon-days without exactly 2 urgent slots', n; END IF;

  SELECT count(*) INTO n FROM slots
  WHERE kind = 'urgent'
    AND ((release_at AT TIME ZONE 'Asia/Tehran')::time
         <> CASE WHEN extract(isodow FROM starts_at AT TIME ZONE 'Asia/Tehran') = 4 THEN time '11:00' ELSE time '12:00' END
         OR release_at >= starts_at);
  IF n > 0 THEN RAISE EXCEPTION '% urgent slots with a wrong release time', n; END IF;

  -- Appointments fit their slot and the right kind of provider
  SELECT count(*) INTO n FROM appointments a
  JOIN slots sl ON sl.id = a.slot_id
  JOIN staff st ON st.id = sl.provider_id
  JOIN appointment_types t ON t.id = a.type
  WHERE t.minutes > sl.minutes OR t.provider_role <> st.role;
  IF n > 0 THEN RAISE EXCEPTION '% appointments do not fit their slot', n; END IF;

  -- Past appointments are finished; future ones are not
  SELECT count(*) INTO n FROM appointments a JOIN slots sl ON sl.id = a.slot_id
  WHERE (sl.starts_at < now() AND a.status IN ('proposed','confirmed'))
     OR (sl.starts_at > now() AND a.status IN ('done','no_show'));
  IF n > 0 THEN RAISE EXCEPTION '% appointments with a status that does not match their time', n; END IF;

  -- Double booking is blocked (A4 test 4)
  SELECT a.slot_id, a.patient_id INTO s, p FROM appointments a WHERE a.status = 'confirmed' LIMIT 1;
  BEGIN
    INSERT INTO appointments (slot_id, patient_id, type, created_by) VALUES (s, p, 'follow_up', 'agent');
    RAISE EXCEPTION 'double booking was allowed';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;

  -- A cancelled booking frees the slot
  BEGIN
    UPDATE appointments SET status = 'cancelled' WHERE slot_id = s;
    INSERT INTO appointments (slot_id, patient_id, type, created_by) VALUES (s, p, 'follow_up', 'agent');
    RAISE EXCEPTION 'rollback';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'rollback' THEN RAISE; END IF;
  END;

  -- Same webhook twice → one event (A2 test 3)
  BEGIN
    INSERT INTO events (channel, direction, text, source_ref) VALUES ('instagram', 'incoming', 'dup', 'demo-msg-0001');
    RAISE EXCEPTION 'duplicate event was allowed';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;

  -- Every rule hit in requests is a known red-flag id (a3-triage/red-flags.json)
  SELECT count(*) INTO n FROM requests, unnest(rule_hits) h
  WHERE h NOT IN ('chest_pain','breathing','coughing_blood','heavy_bleeding','fainting_confusion',
                  'one_side_weakness','cold_blue_limb','open_fracture','fever_after_surgery',
                  'calf_pain_swelling','wound_problem','new_numbness','uncontrolled_pain',
                  'fall_after_surgery','hip_dislocation_signs','tight_cast');
  IF n > 0 THEN RAISE EXCEPTION '% unknown rule hits', n; END IF;

  -- Every P1/P2 request has a staff alert (A6)
  SELECT count(*) INTO n FROM requests r
  WHERE r.priority IN ('P1','P2')
    AND NOT EXISTS (SELECT 1 FROM notifications x WHERE x.request_id = r.id AND x.kind = 'alert');
  IF n > 0 THEN RAISE EXCEPTION '% P1/P2 requests without an alert', n; END IF;

  -- No P1 request ever has an appointment (P1 = call 115, no booking)
  SELECT count(*) INTO n FROM appointments a JOIN requests r ON r.id = a.request_id WHERE r.priority = 'P1';
  IF n > 0 THEN RAISE EXCEPTION '% P1 requests with a booking', n; END IF;

  -- Queue order: priority first, then oldest first
  SELECT count(*) INTO n FROM (
    SELECT priority, created_at,
           lag(priority) OVER () AS prev_p, lag(created_at) OVER () AS prev_t
    FROM queue) q
  WHERE prev_p > priority OR (prev_p = priority AND prev_t > created_at);
  IF n > 0 THEN RAISE EXCEPTION 'queue view is out of order'; END IF;

  SELECT count(*) INTO n FROM queue;
  IF n = 0 THEN RAISE EXCEPTION 'queue view is empty'; END IF;

  -- Fictional data only: every phone in the seed range +98 999 999 01xx
  SELECT count(*) INTO n FROM patients WHERE phone !~ '^\+9899999901\d{2}$';
  IF n > 0 THEN RAISE EXCEPTION '% patient phones outside the seed range +98 999 999 01xx', n; END IF;

  -- All agents start switched off
  SELECT count(*) INTO n FROM agent_settings WHERE enabled;
  IF n > 0 THEN RAISE EXCEPTION '% agents switched on in the seed', n; END IF;

  RAISE NOTICE 'all checks passed';
END $$;
