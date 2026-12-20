-- Migration 007 (2026-12-20): appointment status history, SMS log with retries, private link per appointment.
-- Adds tables and one column, widens one check; deletes nothing; safe to run twice. schema.sql already has it.
-- 'confirmed' still means the clinic confirmed. The patient's own "I will come" is patient_confirmed_at.

ALTER TABLE appointments DROP CONSTRAINT IF EXISTS appointments_status_check;
ALTER TABLE appointments ADD CONSTRAINT appointments_status_check
  CHECK (status IN ('proposed','confirmed','cancelled','done','no_show','expired'));
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS patient_confirmed_at timestamptz;

-- Every status change of an appointment, who did it and when.
CREATE TABLE IF NOT EXISTS appointment_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seq bigserial,                                 -- stable order when two changes share a timestamp
  appointment_id uuid NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
  from_status text,
  to_status text NOT NULL,
  actor text NOT NULL CHECK (actor IN ('staff','agent','patient','system')),
  staff_id uuid REFERENCES staff(id),
  note text,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS appointment_history_by_appt ON appointment_history (appointment_id, at);

-- One private link per appointment: /appt/<token>. Valid until the appointment starts.
CREATE TABLE IF NOT EXISTS appointment_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL UNIQUE REFERENCES appointments(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,                    -- random, 32 characters
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

-- Every text message: what, to whom, result. dedupe_key stops a second message for the same event.
CREATE TABLE IF NOT EXISTS sms_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid REFERENCES appointments(id) ON DELETE SET NULL,
  patient_id uuid REFERENCES patients(id) ON DELETE SET NULL,
  to_phone text,
  kind text NOT NULL CHECK (kind IN ('booking','reminder','cancel_notice','waitlist_offer')),
  body text NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sending','sent','failed','skipped')),
  attempts int NOT NULL DEFAULT 0,
  provider text,
  provider_ref text,
  error text,
  dedupe_key text NOT NULL UNIQUE,               -- e.g. booking:<appointment id>
  created_at timestamptz NOT NULL DEFAULT now(),
  last_attempt_at timestamptz,
  sent_at timestamptz
);
CREATE INDEX IF NOT EXISTS sms_log_by_appt ON sms_log (appointment_id, created_at);
CREATE INDEX IF NOT EXISTS sms_log_recent ON sms_log (created_at DESC);

-- One row per try, so errors and retries stay visible.
CREATE TABLE IF NOT EXISTS sms_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sms_id uuid NOT NULL REFERENCES sms_log(id) ON DELETE CASCADE,
  ok boolean NOT NULL,
  error text,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sms_attempts_by_sms ON sms_attempts (sms_id, at);
