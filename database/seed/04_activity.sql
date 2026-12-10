-- Seed 04: appointments, post-surgery care, conversations, calls, requests, alerts.
-- All fictional. Dates are relative to the day the seed runs (Tehran time).
-- Run in one session after 01–03 (the helper functions live in pg_temp).
-- Appointment times are morning times that exist on every working day, Thursday included.

-- ---------------------------------------------------------------
-- Helpers (session only)
-- ---------------------------------------------------------------

-- Today in Tehran
CREATE FUNCTION pg_temp.today() RETURNS date LANGUAGE sql AS
$$ SELECT (now() AT TIME ZONE 'Asia/Tehran')::date $$;

-- The nth working day (not Friday) after today (n > 0) or before today (n < 0)
CREATE FUNCTION pg_temp.wd(n int) RETURNS date LANGUAGE plpgsql AS $$
DECLARE
  d date := pg_temp.today();
  left_ int := abs(n);
BEGIN
  WHILE left_ > 0 LOOP
    d := d + sign(n)::int;
    IF extract(isodow FROM d) <> 5 THEN left_ := left_ - 1; END IF;
  END LOOP;
  RETURN d;
END $$;

-- A Tehran date + time as timestamptz
CREATE FUNCTION pg_temp.ts(d date, t time) RETURNS timestamptz LANGUAGE sql AS
$$ SELECT (d + t) AT TIME ZONE 'Asia/Tehran' $$;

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
       pg_temp.staff('S. Javadi'), pg_temp.ts(pg_temp.wd(n) - 14, '10:00')
FROM (VALUES
  -- past
  ('Dr. A. Rahimi',  -5, '09:00', '+989999990102', 'new_consultation', 'done'),     -- Ali
  ('Dr. A. Rahimi',  -4, '10:00', '+989999990105', 'follow_up',        'done'),     -- Fatemeh
  ('Dr. L. Sadeghi', -3, '09:30', '+989999990112', 'new_consultation', 'no_show'),  -- Mehdi
  ('N. Bahrami',     -2, '09:45', '+989999990114', 'physio_session',   'done'),     -- Behrouz
  ('Dr. A. Rahimi',  -1, '11:30', '+989999990117', 'post_op_check',    'done'),     -- Mahin
  -- upcoming
  ('Dr. L. Sadeghi',  1, '09:00', '+989999990113', 'new_consultation', 'confirmed'), -- Zahra
  ('Dr. A. Rahimi',   1, '11:00', '+989999990106', 'follow_up',        'confirmed'), -- Reza
  ('N. Bahrami',      1, '10:30', '+989999990120', 'physio_session',   'confirmed'), -- Daniel W.
  ('Dr. A. Rahimi',   2, '09:30', '+989999990120', 'post_op_check',    'confirmed'), -- Daniel W.
  ('N. Bahrami',      2, '11:15', '+989999990117', 'physio_session',   'confirmed'), -- Mahin
  ('Dr. L. Sadeghi',  2, '11:00', '+989999990118', 'follow_up',        'confirmed'), -- Kian
  ('N. Bahrami',      3, '09:45', '+989999990114', 'physio_session',   'confirmed'), -- Behrouz
  ('N. Bahrami',      4, '09:00', '+989999990108', 'physio_session',   'confirmed')  -- Hamed
) AS v(prov, n, t, phone, type, status);

-- A proposal made by the agent, still waiting for staff
INSERT INTO appointments (slot_id, patient_id, type, status, created_by, created_at)
VALUES (pg_temp.slot('Dr. A. Rahimi', pg_temp.wd(5), '10:30'), pg_temp.patient('+989999990105'),
        'follow_up', 'proposed', 'agent', now() - interval '5 hours');               -- Fatemeh

-- ---------------------------------------------------------------
-- Post-surgery care (A5)
-- ---------------------------------------------------------------

INSERT INTO patient_care (patient_id, procedure_id, surgery_date, surgeon_id, status, current_stage)
SELECT pg_temp.patient(phone), proc, pg_temp.today() - days_ago, pg_temp.staff(surgeon), status, stage
FROM (VALUES
  ('+989999990104', 'acl_reconstruction',      1, 'Dr. A. Rahimi',  'on_track',        NULL),                  -- Nima: day-1 message not sent yet (A5 test 1)
  ('+989999990107', 'acl_reconstruction',      3, 'Dr. A. Rahimi',  'urgent',          'Early recovery'),      -- Parisa: fever on day 3
  ('+989999990120', 'acl_reconstruction',      8, 'Dr. A. Rahimi',  'on_track',        'First week'),          -- Daniel W.
  ('+989999990119', 'rotator_cuff_repair',     5, 'Dr. L. Sadeghi', 'needs_attention', 'Early recovery'),      -- Shirin: no answer
  ('+989999990117', 'total_knee_replacement', 16, 'Dr. A. Rahimi',  'on_track',        'Stitches and physio'), -- Mahin
  ('+989999990108', 'acl_reconstruction',     31, 'Dr. A. Rahimi',  'completed',       'One month')            -- Hamed
) AS v(phone, proc, days_ago, surgeon, status, stage);

-- Answered check-ins with nothing worrying (Daniel W.: days 1, 3, 7; Hamed: all five)
INSERT INTO checkins (patient_care_id, step_id, sent_at, answered_at, answers)
SELECT pc.id, cs.id,
       pg_temp.ts(pc.surgery_date + cs.day, '09:00'),
       pg_temp.ts(pc.surgery_date + cs.day, '09:40'),
       jsonb_build_object('pain_0_10', 3, 'fever_yes_no', 'no', 'calf_pain_or_swelling_yes_no', 'no')
FROM patient_care pc
JOIN care_plan_steps cs ON cs.procedure_id = pc.procedure_id
WHERE pc.procedure_id = 'acl_reconstruction'
  AND pc.patient_id IN (pg_temp.patient('+989999990120'), pg_temp.patient('+989999990108'))
  AND pc.surgery_date + cs.day < pg_temp.today();

-- Parisa: day 1 fine
INSERT INTO checkins (patient_care_id, step_id, sent_at, answered_at, answers)
SELECT pc.id, cs.id,
       pg_temp.ts(pc.surgery_date + 1, '09:00'),
       pg_temp.ts(pc.surgery_date + 1, '10:05'),
       '{"pain_0_10": 5, "fever_yes_no": "no", "calf_pain_or_swelling_yes_no": "no"}'
FROM patient_care pc
JOIN care_plan_steps cs ON cs.procedure_id = pc.procedure_id AND cs.day = 1
WHERE pc.patient_id = pg_temp.patient('+989999990107');

-- ---------------------------------------------------------------
-- Stories. One block per conversation so the ids link up.
-- Patient and staff text is in Persian unless the patient's language is English.
-- ---------------------------------------------------------------

-- 1. Parisa, day 3 check-in: fever → P2, staff alerted (A5 test 2)
DO $$
DECLARE conv uuid; ev uuid; req uuid; pc uuid; p uuid := pg_temp.patient('+989999990107');
BEGIN
  SELECT id INTO pc FROM patient_care WHERE patient_id = p;
  INSERT INTO conversations (patient_id, channel, status, last_patient_message_at, created_at)
  VALUES (p, 'followup', 'waiting_staff', now() - interval '40 min', now() - interval '3 hours') RETURNING id INTO conv;
  INSERT INTO messages (conversation_id, direction, sender, text, sent_at) VALUES
    (conv, 'outgoing', 'agent', 'سلام پریسا، پیگیری روز سوم.', now() - interval '3 hours'),
    (conv, 'incoming', 'patient', 'دردم حدود ۷ است. بله تب دارم، صبح ۳۹.۱ بود. زخم خوب است، ساق پا درد ندارد.', now() - interval '40 min'),
    (conv, 'outgoing', 'agent', 'ممنون پریسا. همین الان به تیم درمان خبر می‌دهم. به‌زودی از کلینیک با شما تماس می‌گیرند.', now() - interval '39 min');
  INSERT INTO events (channel, direction, patient_id, conversation_id, text, language, received_at, triaged_at)
  VALUES ('followup', 'incoming', p, conv,
          'دردم حدود ۷ است. بله تب دارم، صبح ۳۹.۱ بود. زخم خوب است، ساق پا درد ندارد.',
          'fa', now() - interval '40 min', now() - interval '39 min') RETURNING id INTO ev;
  INSERT INTO requests (event_id, patient_id, type, priority, red_flags, rule_hits, summary, model_confidence, created_at)
  VALUES (ev, p, 'post_op', 'P2', '{fever_after_surgery}', '{fever_after_surgery}',
          'روز سوم بعد از جراحی ACL: تب ۳۹.۱، درد ۷ از ۱۰', 0.96, now() - interval '39 min') RETURNING id INTO req;
  INSERT INTO checkins (patient_care_id, step_id, sent_at, answered_at, answers, request_id)
  SELECT pc, cs.id, now() - interval '3 hours', now() - interval '40 min',
         '{"pain_0_10": 7, "fever_yes_no": "yes", "wound_redness_or_fluid_yes_no": "no", "calf_pain_or_swelling_yes_no": "no"}', req
  FROM care_plan_steps cs WHERE cs.procedure_id = 'acl_reconstruction' AND cs.day = 3;
  INSERT INTO notifications (request_id, kind, channel, text, sent_at)
  VALUES (req, 'alert', 'telegram', 'P2 · بعد از جراحی · پریسا ن. · تب بعد از جراحی. در پنل باز کنید.', now() - interval '39 min');
END $$;

-- 2. Emily (English speaker), Instagram: opening hours → P4, answered by the agent (A2 test 1)
DO $$
DECLARE conv uuid; ev uuid; p uuid := pg_temp.patient('+989999990101');
  t timestamptz := pg_temp.ts(pg_temp.wd(-1), '19:10');
BEGIN
  INSERT INTO conversations (patient_id, channel, external_ref, status, last_patient_message_at, created_at)
  VALUES (p, 'instagram', 'demo-conv-0001', 'closed', t, t) RETURNING id INTO conv;
  INSERT INTO messages (conversation_id, direction, sender, text, external_id, sent_at) VALUES
    (conv, 'incoming', 'patient', 'Hi! Are you open on Thursday?', 'demo-msg-0001', t),
    (conv, 'outgoing', 'agent', 'Hi Emily! Yes, on Thursday we are open 9:00 to 13:00. Saturday to Wednesday we are open 9:00 to 17:00. Can I help you book a visit?', 'demo-msg-0002', t + interval '20 sec');
  INSERT INTO events (channel, direction, patient_id, conversation_id, text, language, source_ref, received_at, triaged_at)
  VALUES ('instagram', 'incoming', p, conv, 'Hi! Are you open on Thursday?', 'en', 'demo-msg-0001', t, t + interval '5 sec')
  RETURNING id INTO ev;
  INSERT INTO requests (event_id, patient_id, type, priority, summary, suggested_reply, model_confidence, status, created_at, done_at)
  VALUES (ev, p, 'question', 'P4', 'ساعت کاری پنجشنبه را پرسیده است', 'On Thursday we are open 9:00 to 13:00.',
          0.98, 'done', t + interval '5 sec', t + interval '20 sec');
END $$;

-- 3. Sara, Instagram (Persian): knee consult → P3, slot proposed by the agent (A2 test 2)
DO $$
DECLARE conv uuid; ev uuid; req uuid; p uuid := pg_temp.patient('+989999990103');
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
  VALUES (ev, p, 'new_appointment', 'P3', 'چند ماه درد زانوی راست هنگام دویدن؛ وقت مشاوره می‌خواهد',
          0.93, 'in_progress', t + interval '6 sec') RETURNING id INTO req;
  INSERT INTO appointments (slot_id, patient_id, request_id, type, status, created_by, created_at)
  VALUES (pg_temp.slot('Dr. A. Rahimi', pg_temp.wd(3), '10:00'), p, req, 'new_consultation', 'proposed', 'agent', t + interval '25 sec');
END $$;

-- 4. Babak, phone call at 02:00: new knee consult → P3, slot proposed (A1 test 1)
DO $$
DECLARE conv uuid; ev uuid; req uuid; p uuid := pg_temp.patient('+989999990110');
  t timestamptz := pg_temp.ts(pg_temp.today() - 1, '02:00');
BEGIN
  INSERT INTO conversations (patient_id, channel, external_ref, status, last_patient_message_at, created_at)
  VALUES (p, 'phone', 'demo-call-0001', 'closed', t, t) RETURNING id INTO conv;
  INSERT INTO calls (conversation_id, patient_id, from_phone, external_id, started_at, ended_at, outcome, transcript, summary)
  VALUES (conv, p, '+989999990110', 'demo-call-0001', t, t + interval '3 min 40 sec', 'booked',
          'دستیار: کلینیک ارتوپدی سرو، این تماس را دستیار خودکار پاسخ می‌دهد. چطور می‌توانم کمکتان کنم؟ '
          || 'تماس‌گیرنده: سلام، دو هفته پیش موقع فوتبال زانوی چپم پیچ خورد و هنوز درد دارد. می‌توانم دکتر را ببینم؟ '
          || 'دستیار: یک وقت مشاوره با دکتر رحیمی پیشنهاد می‌کنم. همکاران ما با پیامک تأیید می‌کنند.',
          'درد زانوی چپ دو هفته بعد از پیچ خوردن در فوتبال؛ وقت مشاوره با دکتر رحیمی پیشنهاد شد');
  INSERT INTO events (channel, direction, patient_id, conversation_id, text, language, source_ref, received_at, triaged_at)
  VALUES ('phone', 'incoming', p, conv,
          'دو هفته پیش موقع فوتبال زانوی چپم پیچ خورد و هنوز درد دارد. می‌توانم دکتر را ببینم؟',
          'fa', 'demo-call-0001', t, t + interval '10 sec') RETURNING id INTO ev;
  INSERT INTO requests (event_id, patient_id, type, priority, summary, model_confidence, status, created_at)
  VALUES (ev, p, 'new_appointment', 'P3', 'درد زانوی چپ دو هفته بعد از پیچ خوردن؛ وقت مشاوره می‌خواهد',
          0.91, 'in_progress', t + interval '10 sec') RETURNING id INTO req;
  INSERT INTO appointments (slot_id, patient_id, request_id, type, status, created_by, created_at)
  VALUES (pg_temp.slot('Dr. A. Rahimi', pg_temp.wd(4), '09:00'), p, req, 'new_consultation', 'proposed', 'agent', t + interval '2 min');
END $$;

-- 5. Leila, call dropped mid-sentence → text sent, call-back open (A1 tests 2–3)
DO $$
DECLARE conv uuid; ev uuid; req uuid; p uuid := pg_temp.patient('+989999990111');
  t timestamptz := pg_temp.ts(pg_temp.wd(-1), '16:50');
BEGIN
  INSERT INTO conversations (patient_id, channel, external_ref, status, last_patient_message_at, created_at)
  VALUES (p, 'phone', 'demo-call-0002', 'waiting_staff', t, t) RETURNING id INTO conv;
  INSERT INTO calls (conversation_id, patient_id, from_phone, external_id, started_at, ended_at, outcome, transcript, summary, callback_sent_at)
  VALUES (conv, p, '+989999990111', 'demo-call-0002', t, t + interval '35 sec', 'dropped',
          'دستیار: کلینیک ارتوپدی سرو، چطور می‌توانم کمکتان کنم؟ تماس‌گیرنده: سلام، درباره‌ی شانه‌ام تماس گرفتم، می‌خواستم',
          'تماس قطع شد؛ درباره‌ی شانه گفت', t + interval '50 sec');
  INSERT INTO events (channel, direction, patient_id, conversation_id, text, language, source_ref, received_at, triaged_at)
  VALUES ('phone', 'incoming', p, conv, 'سلام، درباره‌ی شانه‌ام تماس گرفتم، می‌خواستم',
          'fa', 'demo-call-0002', t, t + interval '45 sec') RETURNING id INTO ev;
  INSERT INTO requests (event_id, patient_id, type, priority, summary, missing, model_confidence, status, created_at)
  VALUES (ev, p, 'other', 'P3', 'تماس قطع شد؛ درباره‌ی شانه گفت. علت تماس معلوم نیست', '{reason}',
          0.55, 'waiting_patient', t + interval '45 sec') RETURNING id INTO req;
  INSERT INTO callbacks (request_id, patient_id, phone, reason, priority, due_at, created_at)
  VALUES (req, p, '+989999990111', 'تماس قطع‌شده درباره‌ی شانه', 'P3', pg_temp.ts(pg_temp.wd(1), '10:00'), t + interval '45 sec');
END $$;

-- 6. Mehdi, phone: chest pain → P1, told to call 115, staff alerted, closed (A1 test 4)
DO $$
DECLARE conv uuid; ev uuid; req uuid; p uuid := pg_temp.patient('+989999990112');
  t timestamptz := pg_temp.ts(pg_temp.wd(-2), '11:15');
  desk uuid := pg_temp.staff('S. Javadi');
BEGIN
  INSERT INTO conversations (patient_id, channel, external_ref, status, last_patient_message_at, created_at)
  VALUES (p, 'phone', 'demo-call-0003', 'closed', t, t) RETURNING id INTO conv;
  INSERT INTO calls (conversation_id, patient_id, from_phone, external_id, started_at, ended_at, outcome, transcript, summary)
  VALUES (conv, p, '+989999990112', 'demo-call-0003', t, t + interval '50 sec', 'emergency',
          'تماس‌گیرنده: برای مچ دستم می‌خواستم وقت بگیرم، ولی بیست دقیقه است درد قفسه سینه دارم. '
          || 'دستیار: لطفاً همین الان با اورژانس ۱۱۵ تماس بگیرید. همین الان به تیم درمان خبر می‌دهم.',
          'درد قفسه سینه؛ به او گفته شد با ۱۱۵ تماس بگیرد؛ به کارکنان خبر داده شد');
  INSERT INTO events (channel, direction, patient_id, conversation_id, text, language, source_ref, received_at, triaged_at)
  VALUES ('phone', 'incoming', p, conv,
          'برای مچ دستم می‌خواستم وقت بگیرم، ولی بیست دقیقه است درد قفسه سینه دارم.',
          'fa', 'demo-call-0003', t, t + interval '3 sec') RETURNING id INTO ev;
  INSERT INTO requests (event_id, patient_id, type, priority, red_flags, rule_hits, summary, model_confidence,
                        status, assigned_to, created_at, done_at)
  VALUES (ev, p, 'urgent', 'P1', '{chest_pain}', '{chest_pain}', 'درد قفسه سینه هنگام تماس؛ گفته شد با ۱۱۵ تماس بگیرد',
          0.99, 'done', desk, t + interval '3 sec', t + interval '25 min') RETURNING id INTO req;
  INSERT INTO notifications (request_id, kind, channel, text, sent_at, acknowledged_at, acknowledged_by)
  VALUES (req, 'alert', 'telegram', 'P1 · تلفن · مهدی ک. · درد قفسه سینه. گفته شد با ۱۱۵ تماس بگیرد.',
          t + interval '5 sec', t + interval '2 min', desk);
  INSERT INTO staff_actions (staff_id, action, target_table, target_id, note, created_at) VALUES
    (desk, 'acknowledge_alert', 'requests', req, NULL, t + interval '2 min'),
    (desk, 'close_request', 'requests', req, 'تماس گرفتم. بیمار در بیمارستان بود.', t + interval '25 min');
END $$;

-- 7. Kian, SMS: wants to move his appointment → P4 reschedule, new
DO $$
DECLARE conv uuid; ev uuid; p uuid := pg_temp.patient('+989999990118');
  t timestamptz := now() - interval '1 hour';
BEGIN
  INSERT INTO conversations (patient_id, channel, external_ref, status, last_patient_message_at, created_at)
  VALUES (p, 'sms', 'demo-sms-0001', 'open', t, t) RETURNING id INTO conv;
  INSERT INTO messages (conversation_id, direction, sender, text, external_id, sent_at)
  VALUES (conv, 'incoming', 'patient', 'سلام، می‌شه نوبتم با دکتر صادقی رو چند روز عقب بندازم؟', 'demo-sms-0001', t);
  INSERT INTO events (channel, direction, patient_id, conversation_id, text, language, source_ref, received_at, triaged_at)
  VALUES ('sms', 'incoming', p, conv, 'سلام، می‌شه نوبتم با دکتر صادقی رو چند روز عقب بندازم؟',
          'fa', 'demo-sms-0001', t, t + interval '4 sec') RETURNING id INTO ev;
  INSERT INTO requests (event_id, patient_id, type, priority, summary, model_confidence, created_at)
  VALUES (ev, p, 'reschedule', 'P4', 'می‌خواهد نوبت پیگیری با دکتر صادقی را چند روز عقب بیندازد', 0.94, t + interval '4 sec');
END $$;

-- 8. Arash, web form: charged twice → P4 complaint, assigned to admin
DO $$
DECLARE conv uuid; ev uuid; p uuid := pg_temp.patient('+989999990116');
  t timestamptz := now() - interval '26 hours';
BEGIN
  INSERT INTO conversations (patient_id, channel, status, last_patient_message_at, created_at)
  VALUES (p, 'web', 'waiting_staff', t, t) RETURNING id INTO conv;
  INSERT INTO messages (conversation_id, direction, sender, text, sent_at)
  VALUES (conv, 'incoming', 'patient', 'فکر می‌کنم هزینه‌ی جلسه‌ی آخر فیزیوتراپی را دو بار از من گرفته‌اند. لطفاً بررسی کنید.', t);
  INSERT INTO events (channel, direction, patient_id, conversation_id, text, language, received_at, triaged_at)
  VALUES ('web', 'incoming', p, conv, 'فکر می‌کنم هزینه‌ی جلسه‌ی آخر فیزیوتراپی را دو بار از من گرفته‌اند. لطفاً بررسی کنید.',
          'fa', t, t + interval '4 sec') RETURNING id INTO ev;
  INSERT INTO requests (event_id, patient_id, type, priority, summary, model_confidence, status, assigned_to, created_at)
  VALUES (ev, p, 'complaint', 'P4', 'فکر می‌کند هزینه‌ی یک جلسه‌ی فیزیوتراپی دو بار گرفته شده', 0.90,
          'in_progress', pg_temp.staff('M. Tavakoli'), t + interval '4 sec');
END $$;

-- 9. Ava, Instagram after 30 hours with no reply → outside the 24-hour window, staff only (A2 test 5)
DO $$
DECLARE conv uuid; ev uuid; p uuid := pg_temp.patient('+989999990115');
  t timestamptz := now() - interval '30 hours';
BEGIN
  INSERT INTO conversations (patient_id, channel, external_ref, status, last_patient_message_at, created_at)
  VALUES (p, 'instagram', 'demo-conv-0003', 'waiting_staff', t, t) RETURNING id INTO conv;
  INSERT INTO messages (conversation_id, direction, sender, text, external_id, sent_at)
  VALUES (conv, 'incoming', 'patient', 'سلام، رقصنده هستم و یک ماهه مچ پام موقع حرکت صدا می‌ده. شما رقصنده‌ها رو هم می‌بینید؟', 'demo-msg-0005', t);
  INSERT INTO events (channel, direction, patient_id, conversation_id, text, language, source_ref, received_at, triaged_at)
  VALUES ('instagram', 'incoming', p, conv, 'سلام، رقصنده هستم و یک ماهه مچ پام موقع حرکت صدا می‌ده. شما رقصنده‌ها رو هم می‌بینید؟',
          'fa', 'demo-msg-0005', t, t + interval '5 sec') RETURNING id INTO ev;
  INSERT INTO requests (event_id, patient_id, type, priority, summary, model_confidence, created_at)
  VALUES (ev, p, 'question', 'P4', 'رقصنده؛ یک ماه صدای مچ پا؛ می‌پرسد آیا رقصنده‌ها را هم می‌بینیم', 0.88, t + interval '5 sec');
END $$;

-- 10. Ali, phone: says "fever after my surgery", but no surgery on record → P2 by rule with a flag;
--     staff called back and lowered it to P3 with a reason (docs/priority-rules.md, "Checking what patients tell us")
DO $$
DECLARE conv uuid; ev uuid; req uuid; p uuid := pg_temp.patient('+989999990102');
  t timestamptz := now() - interval '4 hours';
  desk uuid := pg_temp.staff('S. Javadi');
BEGIN
  INSERT INTO conversations (patient_id, channel, external_ref, status, last_patient_message_at, created_at)
  VALUES (p, 'phone', 'demo-call-0004', 'waiting_staff', t, t) RETURNING id INTO conv;
  INSERT INTO calls (conversation_id, patient_id, from_phone, external_id, started_at, ended_at, outcome, transcript, summary)
  VALUES (conv, p, '+989999990102', 'demo-call-0004', t, t + interval '2 min', 'callback',
          'تماس‌گیرنده: بعد از عمل زانوم تب دارم، می‌خوام همین فردا دکتر رو ببینم. '
          || 'دستیار: همین الان به تیم درمان خبر می‌دهم. یکی از همکاران تا یک ساعت دیگر با شما تماس می‌گیرد.',
          'می‌گوید بعد از عمل زانو تب دارد؛ همکاران تماس می‌گیرند');
  INSERT INTO events (channel, direction, patient_id, conversation_id, text, language, source_ref, received_at, triaged_at)
  VALUES ('phone', 'incoming', p, conv, 'بعد از عمل زانوم تب دارم، می‌خوام همین فردا دکتر رو ببینم.',
          'fa', 'demo-call-0004', t, t + interval '4 sec') RETURNING id INTO ev;
  INSERT INTO requests (event_id, patient_id, type, priority, red_flags, rule_hits, flags, summary, model_confidence,
                        status, assigned_to, created_at,
                        original_priority, priority_changed_by, priority_change_reason, priority_changed_at)
  VALUES (ev, p, 'post_op', 'P3', '{fever_after_surgery}', '{fever_after_surgery}', '{no_surgery_on_record}',
          'می‌گوید بعد از عمل زانو تب دارد؛ جراحی‌ای در این کلینیک ثبت نشده', 0.82,
          'in_progress', desk, t + interval '4 sec',
          'P2', desk, 'تماس گرفتم: عمل دو سال پیش در بیمارستان دیگری بوده. تب ندارد (۳۶.۹)، فقط درد خفیف. وقت عادی این هفته.',
          t + interval '35 min') RETURNING id INTO req;
  INSERT INTO notifications (request_id, kind, channel, text, sent_at, acknowledged_at, acknowledged_by)
  VALUES (req, 'alert', 'telegram', 'P2 · تلفن · علی م. · تب بعد از جراحی · ⚠ جراحی ثبت نشده. در پنل باز کنید.',
          t + interval '6 sec', t + interval '10 min', desk);
  INSERT INTO staff_actions (staff_id, action, target_table, target_id, note, created_at) VALUES
    (desk, 'acknowledge_alert', 'requests', req, NULL, t + interval '10 min'),
    (desk, 'change_priority', 'requests', req, 'P2 → P3', t + interval '35 min');
END $$;

-- Staff confirmed the staff-booked upcoming appointments
INSERT INTO staff_actions (staff_id, action, target_table, target_id, created_at)
SELECT confirmed_by, 'confirm_appointment', 'appointments', id, created_at + interval '1 min'
FROM appointments WHERE status = 'confirmed';
