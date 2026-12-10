-- Seed 04: appointments, post-surgery care, conversations, calls, requests, alerts.
-- All fictional. Dates are relative to the day the seed runs.
-- Run in one session after 01–03 (the helper functions live in pg_temp).

-- ---------------------------------------------------------------
-- Helpers (session only)
-- ---------------------------------------------------------------

-- Today in Toronto
CREATE FUNCTION pg_temp.today() RETURNS date LANGUAGE sql AS
$$ SELECT (now() AT TIME ZONE 'America/Toronto')::date $$;

-- The nth weekday after today (n > 0) or before today (n < 0)
CREATE FUNCTION pg_temp.wd(n int) RETURNS date LANGUAGE plpgsql AS $$
DECLARE
  d date := pg_temp.today();
  left_ int := abs(n);
BEGIN
  WHILE left_ > 0 LOOP
    d := d + sign(n)::int;
    IF extract(isodow FROM d) < 6 THEN left_ := left_ - 1; END IF;
  END LOOP;
  RETURN d;
END $$;

-- A Toronto date + time as timestamptz
CREATE FUNCTION pg_temp.ts(d date, t time) RETURNS timestamptz LANGUAGE sql AS
$$ SELECT (d + t) AT TIME ZONE 'America/Toronto' $$;

CREATE FUNCTION pg_temp.patient(p_phone text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE r uuid;
BEGIN SELECT id INTO STRICT r FROM patients WHERE phone = p_phone; RETURN r; END $$;

CREATE FUNCTION pg_temp.staff(p_name text) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE r uuid;
BEGIN SELECT id INTO STRICT r FROM staff WHERE name = p_name; RETURN r; END $$;

CREATE FUNCTION pg_temp.slot(p_provider text, d date, t time) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE r uuid;
BEGIN
  SELECT id INTO STRICT r FROM slots
  WHERE provider_id = pg_temp.staff(p_provider) AND starts_at = pg_temp.ts(d, t);
  RETURN r;
END $$;

-- ---------------------------------------------------------------
-- Appointments without a request (booked by staff)
-- ---------------------------------------------------------------

INSERT INTO appointments (slot_id, patient_id, type, status, created_by, confirmed_by, created_at)
SELECT pg_temp.slot(prov, pg_temp.wd(n), t::time), pg_temp.patient(phone), type, status, 'staff',
       pg_temp.staff('J. Okafor'), pg_temp.ts(pg_temp.wd(n) - 14, '10:00')
FROM (VALUES
  -- past
  ('Dr. A. Rahimi', -5, '09:00', '+14165550102', 'new_consultation', 'done'),     -- Liam
  ('Dr. A. Rahimi', -4, '10:00', '+14165550105', 'follow_up',        'done'),     -- Emma
  ('Dr. L. Chen',   -3, '08:30', '+14165550112', 'new_consultation', 'no_show'),  -- Daniel
  ('N. Bouchard',   -2, '09:30', '+14165550114', 'physio_session',   'done'),     -- Benjamin
  ('Dr. A. Rahimi', -1, '14:00', '+14165550117', 'post_op_check',    'done'),     -- Grace
  -- upcoming
  ('Dr. L. Chen',    1, '09:00', '+14165550113', 'new_consultation', 'confirmed'), -- Zahra
  ('Dr. A. Rahimi',  1, '11:00', '+14165550106', 'follow_up',        'confirmed'), -- Reza
  ('N. Bouchard',    1, '10:15', '+14165550120', 'physio_session',   'confirmed'), -- Owen
  ('Dr. A. Rahimi',  2, '09:30', '+14165550120', 'post_op_check',    'confirmed'), -- Owen
  ('N. Bouchard',    2, '13:00', '+14165550117', 'physio_session',   'confirmed'), -- Grace
  ('Dr. L. Chen',    2, '14:30', '+14165550118', 'follow_up',        'confirmed'), -- Kian
  ('N. Bouchard',    3, '09:30', '+14165550114', 'physio_session',   'confirmed'), -- Benjamin
  ('N. Bouchard',    4, '08:00', '+14165550108', 'physio_session',   'confirmed')  -- Lucas
) AS v(prov, n, t, phone, type, status);

-- A proposal made by the agent, still waiting for staff
INSERT INTO appointments (slot_id, patient_id, type, status, created_by, created_at)
VALUES (pg_temp.slot('Dr. A. Rahimi', pg_temp.wd(5), '14:30'), pg_temp.patient('+14165550105'),
        'follow_up', 'proposed', 'agent', now() - interval '5 hours');               -- Emma

-- ---------------------------------------------------------------
-- Post-surgery care (A5)
-- ---------------------------------------------------------------

INSERT INTO patient_care (patient_id, procedure_id, surgery_date, surgeon_id, status, current_stage)
SELECT pg_temp.patient(phone), proc, pg_temp.today() - days_ago, pg_temp.staff(surgeon), status, stage
FROM (VALUES
  ('+14165550104', 'acl_reconstruction',      1, 'Dr. A. Rahimi', 'on_track',        NULL),                  -- Noah: day-1 message not sent yet (A5 test 1)
  ('+14165550107', 'acl_reconstruction',      3, 'Dr. A. Rahimi', 'urgent',          'Early recovery'),      -- Ava: fever on day 3
  ('+14165550120', 'acl_reconstruction',      8, 'Dr. A. Rahimi', 'on_track',        'First week'),          -- Owen
  ('+14165550119', 'rotator_cuff_repair',     5, 'Dr. L. Chen',   'needs_attention', 'Early recovery'),      -- Isabella: no answer
  ('+14165550117', 'total_knee_replacement', 16, 'Dr. A. Rahimi', 'on_track',        'Stitches and physio'), -- Grace
  ('+14165550108', 'acl_reconstruction',     31, 'Dr. A. Rahimi', 'completed',       'One month')            -- Lucas
) AS v(phone, proc, days_ago, surgeon, status, stage);

-- Answered check-ins with nothing worrying (Owen: days 1, 3, 7; Lucas: all five)
INSERT INTO checkins (patient_care_id, step_id, sent_at, answered_at, answers)
SELECT pc.id, cs.id,
       pg_temp.ts(pc.surgery_date + cs.day, '09:00'),
       pg_temp.ts(pc.surgery_date + cs.day, '09:40'),
       jsonb_build_object('pain_0_10', 3, 'fever_yes_no', 'no', 'calf_pain_or_swelling_yes_no', 'no')
FROM patient_care pc
JOIN care_plan_steps cs ON cs.procedure_id = pc.procedure_id
WHERE pc.procedure_id = 'acl_reconstruction'
  AND pc.patient_id IN (pg_temp.patient('+14165550120'), pg_temp.patient('+14165550108'))
  AND pc.surgery_date + cs.day < pg_temp.today();

-- Ava: day 1 fine
INSERT INTO checkins (patient_care_id, step_id, sent_at, answered_at, answers)
SELECT pc.id, cs.id,
       pg_temp.ts(pc.surgery_date + 1, '09:00'),
       pg_temp.ts(pc.surgery_date + 1, '10:05'),
       '{"pain_0_10": 5, "fever_yes_no": "no", "calf_pain_or_swelling_yes_no": "no"}'
FROM patient_care pc
JOIN care_plan_steps cs ON cs.procedure_id = pc.procedure_id AND cs.day = 1
WHERE pc.patient_id = pg_temp.patient('+14165550107');

-- ---------------------------------------------------------------
-- Stories. One block per conversation so the ids link up.
-- ---------------------------------------------------------------

-- 1. Ava, day 3 check-in: fever → P2, staff alerted (A5 test 2)
DO $$
DECLARE conv uuid; ev uuid; req uuid; pc uuid; p uuid := pg_temp.patient('+14165550107');
BEGIN
  SELECT id INTO pc FROM patient_care WHERE patient_id = p;
  INSERT INTO conversations (patient_id, channel, status, last_patient_message_at, created_at)
  VALUES (p, 'followup', 'waiting_staff', now() - interval '40 min', now() - interval '3 hours') RETURNING id INTO conv;
  INSERT INTO messages (conversation_id, direction, sender, text, sent_at) VALUES
    (conv, 'outgoing', 'agent', 'Hi Ava, day 3 check-in.', now() - interval '3 hours'),
    (conv, 'incoming', 'patient', 'Pain is about 7. Yes I have a fever, 39.1 this morning. Wound looks ok, no calf pain.', now() - interval '40 min'),
    (conv, 'outgoing', 'agent', 'Thank you, Ava. I''m letting the team know right now. Someone from the clinic will call you soon.', now() - interval '39 min');
  INSERT INTO events (channel, direction, patient_id, conversation_id, text, language, received_at, triaged_at)
  VALUES ('followup', 'incoming', p, conv,
          'Pain is about 7. Yes I have a fever, 39.1 this morning. Wound looks ok, no calf pain.',
          'en', now() - interval '40 min', now() - interval '39 min') RETURNING id INTO ev;
  INSERT INTO requests (event_id, patient_id, type, priority, red_flags, rule_hits, summary, model_confidence, created_at)
  VALUES (ev, p, 'post_op', 'P2', '{fever_after_surgery}', '{fever_after_surgery}',
          'Day 3 after ACL reconstruction: fever 39.1, pain 7/10', 0.96, now() - interval '39 min') RETURNING id INTO req;
  INSERT INTO checkins (patient_care_id, step_id, sent_at, answered_at, answers, request_id)
  SELECT pc, cs.id, now() - interval '3 hours', now() - interval '40 min',
         '{"pain_0_10": 7, "fever_yes_no": "yes", "wound_redness_or_fluid_yes_no": "no", "calf_pain_or_swelling_yes_no": "no"}', req
  FROM care_plan_steps cs WHERE cs.procedure_id = 'acl_reconstruction' AND cs.day = 3;
  INSERT INTO notifications (request_id, kind, channel, text, sent_at)
  VALUES (req, 'alert', 'telegram', 'P2 · post-op · Ava W. · fever after surgery. Open in panel.', now() - interval '39 min');
END $$;

-- 2. Olivia, Instagram (English): opening hours → P4, answered by the agent (A2 test 1)
DO $$
DECLARE conv uuid; ev uuid; p uuid := pg_temp.patient('+14165550101');
  t timestamptz := pg_temp.ts(pg_temp.wd(-1), '19:10');
BEGIN
  INSERT INTO conversations (patient_id, channel, external_ref, status, last_patient_message_at, created_at)
  VALUES (p, 'instagram', 'demo-conv-0001', 'closed', t, t) RETURNING id INTO conv;
  INSERT INTO messages (conversation_id, direction, sender, text, external_id, sent_at) VALUES
    (conv, 'incoming', 'patient', 'Hi! What are your hours on Friday?', 'demo-msg-0001', t),
    (conv, 'outgoing', 'agent', 'Hi Olivia! We are open Monday to Friday, 8:00 to 17:00. Can I help you book a visit?', 'demo-msg-0002', t + interval '20 sec');
  INSERT INTO events (channel, direction, patient_id, conversation_id, text, language, source_ref, received_at, triaged_at)
  VALUES ('instagram', 'incoming', p, conv, 'Hi! What are your hours on Friday?', 'en', 'demo-msg-0001', t, t + interval '5 sec')
  RETURNING id INTO ev;
  INSERT INTO requests (event_id, patient_id, type, priority, summary, suggested_reply, model_confidence, status, created_at, done_at)
  VALUES (ev, p, 'question', 'P4', 'Asks about Friday opening hours', 'We are open Monday to Friday, 8:00 to 17:00.',
          0.98, 'done', t + interval '5 sec', t + interval '20 sec');
END $$;

-- 3. Sara, Instagram (Persian): knee consult → P3, slot proposed by the agent (A2 test 2)
DO $$
DECLARE conv uuid; ev uuid; req uuid; p uuid := pg_temp.patient('+14165550103');
  t timestamptz := now() - interval '3 hours';
BEGIN
  INSERT INTO conversations (patient_id, channel, external_ref, status, last_patient_message_at, created_at)
  VALUES (p, 'instagram', 'demo-conv-0002', 'open', t, t) RETURNING id INTO conv;
  INSERT INTO messages (conversation_id, direction, sender, text, external_id, sent_at) VALUES
    (conv, 'incoming', 'patient', 'سلام، چند ماهه موقع دویدن زانوی راستم درد می‌کنه. می‌خواستم وقت مشاوره بگیرم.', 'demo-msg-0003', t),
    (conv, 'outgoing', 'agent', 'سلام سارا، ممنون که پیام دادید. یک وقت مشاوره با دکتر رحیمی برایتان پیشنهاد شده و همکاران ما به‌زودی آن را تأیید می‌کنند.', 'demo-msg-0004', t + interval '30 sec');
  INSERT INTO events (channel, direction, patient_id, conversation_id, text, language, source_ref, received_at, triaged_at)
  VALUES ('instagram', 'incoming', p, conv,
          'سلام، چند ماهه موقع دویدن زانوی راستم درد می‌کنه. می‌خواستم وقت مشاوره بگیرم.',
          'fa', 'demo-msg-0003', t, t + interval '6 sec') RETURNING id INTO ev;
  INSERT INTO requests (event_id, patient_id, type, priority, summary, model_confidence, status, created_at)
  VALUES (ev, p, 'new_appointment', 'P3', 'Right knee pain when running for a few months; wants a consult',
          0.93, 'in_progress', t + interval '6 sec') RETURNING id INTO req;
  INSERT INTO appointments (slot_id, patient_id, request_id, type, status, created_by, created_at)
  VALUES (pg_temp.slot('Dr. A. Rahimi', pg_temp.wd(3), '10:00'), p, req, 'new_consultation', 'proposed', 'agent', t + interval '25 sec');
END $$;

-- 4. Ethan, phone call at 02:00: new knee consult → P3, slot proposed (A1 test 1)
DO $$
DECLARE conv uuid; ev uuid; req uuid; p uuid := pg_temp.patient('+14165550110');
  t timestamptz := pg_temp.ts(pg_temp.today() - 1, '02:00');
BEGIN
  INSERT INTO conversations (patient_id, channel, external_ref, status, last_patient_message_at, created_at)
  VALUES (p, 'phone', 'demo-call-0001', 'closed', t, t) RETURNING id INTO conv;
  INSERT INTO calls (conversation_id, patient_id, from_phone, external_id, started_at, ended_at, outcome, transcript, summary)
  VALUES (conv, p, '+14165550110', 'demo-call-0001', t, t + interval '3 min 40 sec', 'booked',
          'Agent: Lakeview Orthopaedic Clinic, this call is answered by an automated assistant. How can I help? '
          || 'Caller: Hi, my left knee has been sore since I twisted it playing hockey two weeks ago. Can I see a doctor? '
          || 'Agent: I can offer a new consultation with Dr. Rahimi. The team will confirm it by text.',
          'Left knee sore for two weeks after a hockey twist; new consult proposed with Dr. Rahimi');
  INSERT INTO events (channel, direction, patient_id, conversation_id, text, language, source_ref, received_at, triaged_at)
  VALUES ('phone', 'incoming', p, conv,
          'My left knee has been sore since I twisted it playing hockey two weeks ago. Can I see a doctor?',
          'en', 'demo-call-0001', t, t + interval '10 sec') RETURNING id INTO ev;
  INSERT INTO requests (event_id, patient_id, type, priority, summary, model_confidence, status, created_at)
  VALUES (ev, p, 'new_appointment', 'P3', 'Left knee sore 2 weeks after hockey twist; wants a consult',
          0.91, 'in_progress', t + interval '10 sec') RETURNING id INTO req;
  INSERT INTO appointments (slot_id, patient_id, request_id, type, status, created_by, created_at)
  VALUES (pg_temp.slot('Dr. A. Rahimi', pg_temp.wd(4), '08:30'), p, req, 'new_consultation', 'proposed', 'agent', t + interval '2 min');
END $$;

-- 5. Chloe, call dropped mid-sentence → text sent, call-back open (A1 tests 2–3)
DO $$
DECLARE conv uuid; ev uuid; req uuid; p uuid := pg_temp.patient('+14165550111');
  t timestamptz := pg_temp.ts(pg_temp.wd(-1), '16:50');
BEGIN
  INSERT INTO conversations (patient_id, channel, external_ref, status, last_patient_message_at, created_at)
  VALUES (p, 'phone', 'demo-call-0002', 'waiting_staff', t, t) RETURNING id INTO conv;
  INSERT INTO calls (conversation_id, patient_id, from_phone, external_id, started_at, ended_at, outcome, transcript, summary, callback_sent_at)
  VALUES (conv, p, '+14165550111', 'demo-call-0002', t, t + interval '35 sec', 'dropped',
          'Agent: Lakeview Orthopaedic Clinic, how can I help? Caller: Hi, I''m calling about my shoulder, I wanted to',
          'Call dropped; caller mentioned her shoulder', t + interval '50 sec');
  INSERT INTO events (channel, direction, patient_id, conversation_id, text, language, source_ref, received_at, triaged_at)
  VALUES ('phone', 'incoming', p, conv, 'Hi, I''m calling about my shoulder, I wanted to',
          'en', 'demo-call-0002', t, t + interval '45 sec') RETURNING id INTO ev;
  INSERT INTO requests (event_id, patient_id, type, priority, summary, missing, model_confidence, status, created_at)
  VALUES (ev, p, 'other', 'P3', 'Call dropped; mentioned shoulder. Reason unknown', '{reason}',
          0.55, 'waiting_patient', t + interval '45 sec') RETURNING id INTO req;
  INSERT INTO callbacks (request_id, patient_id, phone, reason, priority, due_at, created_at)
  VALUES (req, p, '+14165550111', 'Dropped call about shoulder', 'P3', pg_temp.ts(pg_temp.wd(1), '10:00'), t + interval '45 sec');
END $$;

-- 6. Daniel, phone: chest pain → P1, told to call 911, staff alerted, closed (A1 test 4)
DO $$
DECLARE conv uuid; ev uuid; req uuid; p uuid := pg_temp.patient('+14165550112');
  t timestamptz := pg_temp.ts(pg_temp.wd(-2), '11:15');
  desk uuid := pg_temp.staff('J. Okafor');
BEGIN
  INSERT INTO conversations (patient_id, channel, external_ref, status, last_patient_message_at, created_at)
  VALUES (p, 'phone', 'demo-call-0003', 'closed', t, t) RETURNING id INTO conv;
  INSERT INTO calls (conversation_id, patient_id, from_phone, external_id, started_at, ended_at, outcome, transcript, summary)
  VALUES (conv, p, '+14165550112', 'demo-call-0003', t, t + interval '50 sec', 'emergency',
          'Caller: I want to book about my wrist, but I''ve also had chest pain for twenty minutes. '
          || 'Agent: Please call 911 now. I''m letting the team know right now.',
          'Chest pain reported; told to call 911; staff alerted');
  INSERT INTO events (channel, direction, patient_id, conversation_id, text, language, source_ref, received_at, triaged_at)
  VALUES ('phone', 'incoming', p, conv,
          'I want to book about my wrist, but I''ve also had chest pain for twenty minutes.',
          'en', 'demo-call-0003', t, t + interval '3 sec') RETURNING id INTO ev;
  INSERT INTO requests (event_id, patient_id, type, priority, red_flags, rule_hits, summary, model_confidence,
                        status, assigned_to, created_at, done_at)
  VALUES (ev, p, 'urgent', 'P1', '{chest_pain}', '{chest_pain}', 'Chest pain during call; told to call 911',
          0.99, 'done', desk, t + interval '3 sec', t + interval '25 min') RETURNING id INTO req;
  INSERT INTO notifications (request_id, kind, channel, text, sent_at, acknowledged_at, acknowledged_by)
  VALUES (req, 'alert', 'telegram', 'P1 · phone · Daniel K. · chest pain. Told to call 911.',
          t + interval '5 sec', t + interval '2 min', desk);
  INSERT INTO staff_actions (staff_id, action, target_table, target_id, note, created_at) VALUES
    (desk, 'acknowledge_alert', 'requests', req, NULL, t + interval '2 min'),
    (desk, 'close_request', 'requests', req, 'Called back. Patient was already at the hospital.', t + interval '25 min');
END $$;

-- 7. Kian, SMS: wants to move his appointment → P4 reschedule, new
DO $$
DECLARE conv uuid; ev uuid; p uuid := pg_temp.patient('+14165550118');
  t timestamptz := now() - interval '1 hour';
BEGIN
  INSERT INTO conversations (patient_id, channel, external_ref, status, last_patient_message_at, created_at)
  VALUES (p, 'sms', 'demo-sms-0001', 'open', t, t) RETURNING id INTO conv;
  INSERT INTO messages (conversation_id, direction, sender, text, external_id, sent_at)
  VALUES (conv, 'incoming', 'patient', 'Hi, can I move my appointment with Dr. Chen to later in the week?', 'demo-sms-0001', t);
  INSERT INTO events (channel, direction, patient_id, conversation_id, text, language, source_ref, received_at, triaged_at)
  VALUES ('sms', 'incoming', p, conv, 'Hi, can I move my appointment with Dr. Chen to later in the week?',
          'en', 'demo-sms-0001', t, t + interval '4 sec') RETURNING id INTO ev;
  INSERT INTO requests (event_id, patient_id, type, priority, summary, model_confidence, created_at)
  VALUES (ev, p, 'reschedule', 'P4', 'Wants to move follow-up with Dr. Chen later in the week', 0.94, t + interval '4 sec');
END $$;

-- 8. Arjun, web form: charged twice → P4 complaint, assigned to admin
DO $$
DECLARE conv uuid; ev uuid; p uuid := pg_temp.patient('+14165550116');
  t timestamptz := now() - interval '26 hours';
BEGIN
  INSERT INTO conversations (patient_id, channel, status, last_patient_message_at, created_at)
  VALUES (p, 'web', 'waiting_staff', t, t) RETURNING id INTO conv;
  INSERT INTO messages (conversation_id, direction, sender, text, sent_at)
  VALUES (conv, 'incoming', 'patient', 'I think I was charged twice for my last physio session. Can someone check?', t);
  INSERT INTO events (channel, direction, patient_id, conversation_id, text, language, received_at, triaged_at)
  VALUES ('web', 'incoming', p, conv, 'I think I was charged twice for my last physio session. Can someone check?',
          'en', t, t + interval '4 sec') RETURNING id INTO ev;
  INSERT INTO requests (event_id, patient_id, type, priority, summary, model_confidence, status, assigned_to, created_at)
  VALUES (ev, p, 'complaint', 'P4', 'Thinks a physio session was charged twice', 0.90,
          'in_progress', pg_temp.staff('M. Lavoie'), t + interval '4 sec');
END $$;

-- 9. Mia, Instagram after 30 hours with no reply → outside the 24-hour window, staff only (A2 test 5)
DO $$
DECLARE conv uuid; ev uuid; p uuid := pg_temp.patient('+14165550115');
  t timestamptz := now() - interval '30 hours';
BEGIN
  INSERT INTO conversations (patient_id, channel, external_ref, status, last_patient_message_at, created_at)
  VALUES (p, 'instagram', 'demo-conv-0003', 'waiting_staff', t, t) RETURNING id INTO conv;
  INSERT INTO messages (conversation_id, direction, sender, text, external_id, sent_at)
  VALUES (conv, 'incoming', 'patient', 'Do you see dancers? My ankle has been clicking for a month.', 'demo-msg-0005', t);
  INSERT INTO events (channel, direction, patient_id, conversation_id, text, language, source_ref, received_at, triaged_at)
  VALUES ('instagram', 'incoming', p, conv, 'Do you see dancers? My ankle has been clicking for a month.',
          'en', 'demo-msg-0005', t, t + interval '5 sec') RETURNING id INTO ev;
  INSERT INTO requests (event_id, patient_id, type, priority, summary, model_confidence, created_at)
  VALUES (ev, p, 'question', 'P4', 'Dancer, ankle clicking for a month; asks if the clinic sees dancers', 0.88, t + interval '5 sec');
END $$;

-- Staff confirmed the staff-booked upcoming appointments
INSERT INTO staff_actions (staff_id, action, target_table, target_id, created_at)
SELECT confirmed_by, 'confirm_appointment', 'appointments', id, created_at + interval '1 min'
FROM appointments WHERE status = 'confirmed';
