-- Clinic Desk: schema (step 1). Fictional data only.
-- Postgres 13+ (gen_random_uuid is built in).
-- All times are stored as timestamptz (UTC) and shown in Asia/Tehran.
-- Load into an empty database. To start again, run reset.sql first.

-- ---------------------------------------------------------------
-- Clinic setup
-- ---------------------------------------------------------------

CREATE TABLE roles (
  key text PRIMARY KEY,                       -- admin, front_desk, surgeon, physio, or r_xxxxxx for a role made in the panel
  label text NOT NULL,                        -- shown in Persian
  builtin boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO roles (key, label, builtin) VALUES
  ('admin', 'مدیر', true), ('front_desk', 'پذیرش', true), ('surgeon', 'جراح', true), ('physio', 'فیزیوتراپ', true);

CREATE TABLE staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,                   -- English; the phone tools and the scheduler look staff up by it
  name_fa text,                         -- shown in the Persian panel
  role text NOT NULL REFERENCES roles(key),
  areas text[] NOT NULL DEFAULT '{}',   -- e.g. {knee,hip}; used to match providers
  telegram_chat_id text,
  active boolean NOT NULL DEFAULT true,
  login_pick boolean NOT NULL DEFAULT false   -- shown in the short name list on the login page
);

CREATE TABLE role_access (
  role text NOT NULL REFERENCES roles(key) ON DELETE CASCADE,            -- admin is never in this table (always every page)
  page text NOT NULL,                                                      -- page key, see panel/lib/roles.js
  allowed boolean NOT NULL DEFAULT false,
  PRIMARY KEY (role, page)
);

INSERT INTO role_access (role, page, allowed) VALUES
  ('front_desk', '/', true),
  ('front_desk', '/calls', true),
  ('front_desk', '/approvals', true),
  ('front_desk', '/patients', true),
  ('front_desk', '/chats', true),
  ('front_desk', '/sms', true),
  ('front_desk', '/followup', true),
  ('front_desk', '/calendar', true),
  ('front_desk', '/reports', true),
  ('front_desk', '/agents', false),
  ('front_desk', '/demo', false),
  ('surgeon', '/', false),
  ('surgeon', '/calls', false),
  ('surgeon', '/approvals', false),
  ('surgeon', '/patients', true),
  ('surgeon', '/chats', false),
  ('surgeon', '/sms', false),
  ('surgeon', '/followup', true),
  ('surgeon', '/calendar', true),
  ('surgeon', '/reports', false),
  ('surgeon', '/agents', false),
  ('surgeon', '/demo', false),
  ('physio', '/', false),
  ('physio', '/calls', false),
  ('physio', '/approvals', false),
  ('physio', '/patients', true),
  ('physio', '/chats', false),
  ('physio', '/sms', false),
  ('physio', '/followup', true),
  ('physio', '/calendar', true),
  ('physio', '/reports', false),
  ('physio', '/agents', false),
  ('physio', '/demo', false)
ON CONFLICT (role, page) DO NOTHING;

CREATE TABLE appointment_types (
  id text PRIMARY KEY,                  -- e.g. 'new_consultation'
  name text NOT NULL,
  minutes int NOT NULL CHECK (minutes > 0),
  provider_role text NOT NULL CHECK (provider_role IN ('surgeon','physio'))
);

CREATE TABLE procedures (
  id text PRIMARY KEY,                  -- e.g. 'acl_reconstruction'
  name text NOT NULL,
  name_fa text
);

CREATE TABLE care_plan_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  procedure_id text NOT NULL REFERENCES procedures(id),
  day int NOT NULL CHECK (day >= 0),
  stage text NOT NULL,                  -- English; patient_care.current_stage holds this value
  stage_fa text,
  message_en text NOT NULL,
  message_fa text,
  questions jsonb NOT NULL DEFAULT '[]',
  UNIQUE (procedure_id, day)
);

CREATE TABLE agent_settings (
  agent text PRIMARY KEY CHECK (agent IN ('a1','a2','a3','a4','a5','a6')),
  enabled boolean NOT NULL DEFAULT false,
  options jsonb NOT NULL DEFAULT '{}'
);

-- ---------------------------------------------------------------
-- Patients and conversations
-- ---------------------------------------------------------------

CREATE TABLE patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  first_name text,
  last_name text,                       -- names as shown in the Persian panel
  first_name_en text,                   -- Latin spelling, for the English panel
  last_name_en text,
  date_of_birth date,
  phone text UNIQUE,                    -- E.164, e.g. +989121234567
  instagram_username text UNIQUE,
  language text NOT NULL DEFAULT 'fa' CHECK (language IN ('en','fa')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid REFERENCES patients(id),
  channel text NOT NULL CHECK (channel IN ('phone','instagram','web','sms','followup')),
  external_ref text,                    -- Zernio conversation id, etc.
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','waiting_staff','closed')),
  last_patient_message_at timestamptz,  -- for the 24-hour Instagram window
  staff_owner uuid REFERENCES staff(id), -- set = a colleague took over; the assistant stays silent (migration 005)
  staff_taken_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (channel, external_ref)
);

CREATE TABLE messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations(id),
  direction text NOT NULL CHECK (direction IN ('incoming','outgoing')),
  sender text NOT NULL CHECK (sender IN ('patient','agent','staff')),
  text text,
  external_id text UNIQUE,              -- provider message id, for de-duplication
  sent_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX messages_by_conversation ON messages (conversation_id, sent_at);

CREATE TABLE calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid REFERENCES conversations(id),
  patient_id uuid REFERENCES patients(id),
  from_phone text,
  external_id text UNIQUE,              -- phone platform call id
  started_at timestamptz,
  ended_at timestamptz,
  outcome text CHECK (outcome IN ('booked','answered','callback','emergency','dropped','missed','transferred')),
  transcript text,
  summary text,
  callback_sent_at timestamptz,
  CHECK (ended_at IS NULL OR started_at IS NULL OR ended_at >= started_at)
);

-- ---------------------------------------------------------------
-- Events, triage, requests (docs/contracts.md)
-- ---------------------------------------------------------------

CREATE TABLE events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel text NOT NULL CHECK (channel IN ('phone','instagram','web','sms','followup')),
  direction text NOT NULL CHECK (direction IN ('incoming','outgoing')),
  patient_id uuid REFERENCES patients(id),
  conversation_id uuid REFERENCES conversations(id),
  text text,
  language text CHECK (language IN ('en','fa')),
  source_ref text,                      -- provider id (Zernio message id, call id)
  received_at timestamptz NOT NULL DEFAULT now(),
  triaged_at timestamptz,
  UNIQUE (channel, source_ref)          -- same webhook twice → one event
);
-- A3 picks up incoming events that are not triaged yet
CREATE INDEX events_to_triage ON events (received_at) WHERE triaged_at IS NULL AND direction = 'incoming';

CREATE TABLE requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES events(id),
  patient_id uuid REFERENCES patients(id),
  type text NOT NULL CHECK (type IN ('new_appointment','reschedule','cancel','question','post_op','complaint','urgent','other')),
  priority text NOT NULL CHECK (priority IN ('P1','P2','P3','P4')),
  red_flags text[] NOT NULL DEFAULT '{}',
  rule_hits text[] NOT NULL DEFAULT '{}',
  summary text,
  missing text[] NOT NULL DEFAULT '{}',
  suggested_reply text,
  model_confidence numeric(3,2) CHECK (model_confidence BETWEEN 0 AND 1),
  -- Notes from A3 for staff; never change the priority (docs/priority-rules.md)
  flags text[] NOT NULL DEFAULT '{}' CHECK (flags <@ ARRAY['new_patient','identity_unverified',
        'no_surgery_on_record','contradicts_history','repeat_downgrades']),
  -- Set when staff change the priority; original_priority keeps what A3 decided
  original_priority text CHECK (original_priority IN ('P1','P2','P3','P4')),
  priority_changed_by uuid REFERENCES staff(id),
  priority_change_reason text,
  priority_changed_at timestamptz,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_progress','waiting_patient','waitlist','done')),
  assigned_to uuid REFERENCES staff(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  done_at timestamptz,
  unreachable_at timestamptz,           -- set when three call-backs got no answer; the request stays open
  CHECK ((status = 'done') = (done_at IS NOT NULL)),
  CHECK ((original_priority IS NULL) = (priority_changed_by IS NULL)
     AND (original_priority IS NULL) = (priority_change_reason IS NULL)
     AND (original_priority IS NULL) = (priority_changed_at IS NULL))
);
CREATE INDEX requests_queue ON requests (status, priority, created_at);

-- Staff call-backs (A1 create_callback, A4 when no urgent slot is left)
CREATE TABLE callbacks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid REFERENCES requests(id),
  patient_id uuid REFERENCES patients(id),
  phone text NOT NULL,
  reason text NOT NULL,
  priority text NOT NULL CHECK (priority IN ('P1','P2','P3','P4')),
  due_at timestamptz NOT NULL,          -- P2: within 1 hour
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','no_answer')),
  attempts int NOT NULL DEFAULT 0,      -- "no answer" tries so far; after 3 the call-back closes
  done_by uuid REFERENCES staff(id),
  done_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX callbacks_open ON callbacks (due_at) WHERE status = 'open';

-- ---------------------------------------------------------------
-- Scheduling (A4)
-- ---------------------------------------------------------------

CREATE TABLE slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id uuid NOT NULL REFERENCES staff(id),
  starts_at timestamptz NOT NULL,
  minutes int NOT NULL CHECK (minutes > 0),
  kind text NOT NULL DEFAULT 'normal' CHECK (kind IN ('normal','urgent')),
  release_at timestamptz,               -- urgent slots open to everyone after this time
  UNIQUE (provider_id, starts_at),
  CHECK (kind = 'urgent' OR release_at IS NULL)
);
CREATE INDEX slots_by_time ON slots (starts_at);

CREATE TABLE appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slot_id uuid NOT NULL REFERENCES slots(id),
  patient_id uuid NOT NULL REFERENCES patients(id),
  request_id uuid REFERENCES requests(id),
  type text NOT NULL REFERENCES appointment_types(id),
  status text NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed','confirmed','cancelled','done','no_show','expired')),
  created_by text NOT NULL CHECK (created_by IN ('agent','staff')),
  confirmed_by uuid REFERENCES staff(id),
  replaces_id uuid REFERENCES appointments(id),   -- agent move: the old appointment stays until staff confirm this one
  patient_confirmed_at timestamptz,               -- the patient pressed confirm on the private link (status 'confirmed' = the clinic confirmed)
  created_at timestamptz NOT NULL DEFAULT now()
);
-- One live appointment per slot (stops double booking)
CREATE UNIQUE INDEX one_booking_per_slot ON appointments (slot_id) WHERE status IN ('proposed','confirmed','done','no_show');
CREATE INDEX appointments_by_patient ON appointments (patient_id);

-- A call-back can belong to an appointment (patient did not confirm); one per appointment. Migration 012.
ALTER TABLE callbacks ADD COLUMN IF NOT EXISTS appointment_id uuid REFERENCES appointments(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS callbacks_one_per_appointment ON callbacks (appointment_id) WHERE appointment_id IS NOT NULL;

-- ---------------------------------------------------------------
-- Post-surgery follow-up (A5)
-- ---------------------------------------------------------------

CREATE TABLE patient_care (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES patients(id),
  procedure_id text NOT NULL REFERENCES procedures(id),
  surgery_date date NOT NULL,
  surgeon_id uuid REFERENCES staff(id),
  status text NOT NULL DEFAULT 'on_track' CHECK (status IN ('on_track','needs_attention','urgent','completed')),
  current_stage text,
  UNIQUE (patient_id, procedure_id, surgery_date)
);

CREATE TABLE checkins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_care_id uuid NOT NULL REFERENCES patient_care(id),
  step_id uuid NOT NULL REFERENCES care_plan_steps(id),
  sent_at timestamptz,
  reminder_sent_at timestamptz,
  answered_at timestamptz,
  answers jsonb,
  request_id uuid REFERENCES requests(id),
  UNIQUE (patient_care_id, step_id)
);

-- ---------------------------------------------------------------
-- Alerts and audit (A6, panel)
-- ---------------------------------------------------------------

CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid REFERENCES requests(id),
  kind text NOT NULL CHECK (kind IN ('alert','reminder','daily_summary')),
  channel text NOT NULL CHECK (channel IN ('telegram','sms','email')),
  text text,                            -- summary only, no full medical text (docs/privacy.md)
  sent_at timestamptz NOT NULL DEFAULT now(),
  acknowledged_at timestamptz,
  acknowledged_by uuid REFERENCES staff(id)
);

CREATE TABLE staff_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid REFERENCES staff(id),
  action text NOT NULL,
  target_table text,
  target_id uuid,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Appointment history, private link and SMS log (migration 007)
-- Every status change of an appointment, who did it and when.
CREATE TABLE appointment_history (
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
CREATE INDEX appointment_history_by_appt ON appointment_history (appointment_id, at);

-- One private link per appointment: /appt/<token>. Valid until the appointment starts.
CREATE TABLE appointment_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL UNIQUE REFERENCES appointments(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,                    -- random, 32 characters
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

-- Every text message: what, to whom, result. dedupe_key stops a second message for the same event.
CREATE TABLE sms_log (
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
  sent_at timestamptz,
  seen_at timestamptz                            -- set when staff open the SMS page; empty = «جدید»
);
CREATE INDEX sms_log_by_appt ON sms_log (appointment_id, created_at);
CREATE INDEX sms_log_recent ON sms_log (created_at DESC);

-- One row per try, so errors and retries stay visible.
CREATE TABLE sms_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sms_id uuid NOT NULL REFERENCES sms_log(id) ON DELETE CASCADE,
  ok boolean NOT NULL,
  error text,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sms_attempts_by_sms ON sms_attempts (sms_id, at);

-- Patient file: intake form, uploaded documents, expiring upload links (migration 006)
CREATE TABLE patient_intake (
  patient_id uuid PRIMARY KEY REFERENCES patients(id) ON DELETE CASCADE,
  chief_complaint text,
  prior_surgeries text,
  medications text,
  allergies text,
  conditions text,
  no_documents boolean NOT NULL DEFAULT false,   -- patient says: I have no photos or reports
  submitted_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by uuid REFERENCES staff(id),
  reviewed_at timestamptz
);

CREATE TABLE patient_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('photo','surgery_report','imaging','lab','other')),
  note text,
  filename text NOT NULL,
  mime text NOT NULL CHECK (mime IN ('image/jpeg','image/png','application/pdf')),
  size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
  data bytea NOT NULL,
  uploaded_by text NOT NULL DEFAULT 'patient',
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  reviewed_by uuid REFERENCES staff(id),
  reviewed_at timestamptz
);
CREATE INDEX patient_documents_by_patient ON patient_documents (patient_id, uploaded_at DESC);

CREATE TABLE patient_upload_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,                    -- random, 32 characters; the link is /intake/<token>
  created_by uuid REFERENCES staff(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);

-- Who saw or sent what (patient uploads, staff views, reviews). Kept even if the file is deleted.
CREATE TABLE document_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL,
  document_id uuid,
  actor text NOT NULL,                           -- 'patient' or 'staff'
  staff_id uuid REFERENCES staff(id),
  action text NOT NULL,                          -- upload, view, review, delete, link_created, intake_saved
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX document_log_by_patient ON document_log (patient_id, at DESC);

-- ---------------------------------------------------------------
-- Views for the panel
-- ---------------------------------------------------------------

-- How often staff lowered each patient's priority in the last 90 days
CREATE VIEW patient_downgrades AS
SELECT patient_id, count(*) AS downgrades_90d
FROM requests
WHERE original_priority IS NOT NULL
  AND priority > original_priority          -- 'P3' > 'P2' means lowered
  AND priority_changed_at > now() - interval '90 days'
GROUP BY patient_id;

-- Open requests: priority first, then oldest first (docs/priority-rules.md)
-- overdue: P1 after 5 minutes, P2 after 1 hour, until there is an outcome
-- (a proposed or confirmed appointment, or a call-back that was done). Taking a request is not an outcome.
CREATE VIEW queue AS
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

-- Slots with no live appointment, from now on
CREATE VIEW free_slots AS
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

-- ---------------------------------------------------------------
-- Default settings: every agent off until switched on in the panel
-- ---------------------------------------------------------------

INSERT INTO agent_settings (agent, options) VALUES
  ('a1', '{}'),
  ('a2', '{}'),
  ('a3', '{}'),
  ('a4', '{"auto_confirm_p4": false}'),
  ('a5', '{}'),
  ('a6', '{}');
