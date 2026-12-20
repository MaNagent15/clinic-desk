-- Moves the demo to today: deletes all activity and loads seed 03 (slots) and 04 (activity) again.
-- Keeps staff, appointment types, procedures, care plans, agent switches and the 20 seed patients.
-- Deletes every other patient (for example the ig_test_* patients made by Instagram tests) with their messages.
-- Only for clinic_demo. Run through refresh.mjs (one session, one transaction), or the nightly n8n workflow.

DO $$
BEGIN
  IF current_database() <> 'clinic_demo' THEN
    RAISE EXCEPTION 'refresh.sql only runs on clinic_demo (this is %)', current_database();
  END IF;
END $$;

TRUNCATE staff_actions, notifications, checkins, callbacks, appointments, requests, events,
         messages, calls, conversations, patient_care, slots,
         patient_documents, patient_intake, patient_upload_links, document_log,
         sms_attempts, sms_log, appointment_links, appointment_history;

DELETE FROM patients
WHERE phone IS NULL OR phone NOT IN (
  '+989999990101','+989999990102','+989999990103','+989999990104','+989999990105',
  '+989999990106','+989999990107','+989999990108','+989999990109','+989999990110',
  '+989999990111','+989999990112','+989999990113','+989999990114','+989999990115',
  '+989999990116','+989999990117','+989999990118','+989999990119','+989999990120');
