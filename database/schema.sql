-- Clinic Desk: draft schema (step 0). Fictional data only.
-- Postgres 13+ (gen_random_uuid is built in).

CREATE TABLE staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  role text NOT NULL CHECK (role IN ('surgeon','physio','front_desk','admin')),
  telegram_chat_id text,
  active boolean NOT NULL DEFAULT true
);

CREATE TABLE patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  first_name text,
  last_name text,
  date_of_birth date,
  phone text UNIQUE,
  instagram_username text UNIQUE,
  language text NOT NULL DEFAULT 'en' CHECK (language IN ('en','fa')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid REFERENCES patients(id),
  channel text NOT NULL CHECK (channel IN ('phone','instagram','web','sms','followup')),
  external_ref text,               -- Zernio conversation id, etc.
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','waiting_staff','closed')),
  last_patient_message_at timestamptz,  -- for the 24-hour Instagram window
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (channel, external_ref)
);

CREATE TABLE messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations(id),
  direction text NOT NULL CHECK (direction IN ('incoming','outgoing')),
  sender text NOT NULL CHECK (sender IN ('patient','agent','staff')),
  text text,
  external_id text UNIQUE,         -- provider message id, for de-duplication
  sent_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE calls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid REFERENCES conversations(id),
  patient_id uuid REFERENCES patients(id),
  from_phone text,
  external_id text UNIQUE,         -- phone platform call id
  started_at timestamptz,
  ended_at timestamptz,
  outcome text CHECK (outcome IN ('booked','answered','callback','emergency','dropped','missed','transferred')),
  transcript text,
  summary text,
  callback_sent_at timestamptz
);

CREATE TABLE events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  channel text NOT NULL,
  direction text NOT NULL,
  patient_id uuid REFERENCES patients(id),
  conversation_id uuid REFERENCES conversations(id),
  text text,
  language text,
  source_ref text,
  received_at timestamptz NOT NULL DEFAULT now(),
  triaged_at timestamptz
);

CREATE TABLE requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES events(id),
  patient_id uuid REFERENCES patients(id),
  type text NOT NULL,
  priority text NOT NULL CHECK (priority IN ('P1','P2','P3','P4')),
  red_flags text[] NOT NULL DEFAULT '{}',
  rule_hits text[] NOT NULL DEFAULT '{}',
  summary text,
  missing text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_progress','waiting_patient','done')),
  assigned_to uuid REFERENCES staff(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  done_at timestamptz
);
CREATE INDEX requests_queue ON requests (status, priority, created_at);

CREATE TABLE slots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_id uuid NOT NULL REFERENCES staff(id),
  starts_at timestamptz NOT NULL,
  minutes int NOT NULL,
  kind text NOT NULL DEFAULT 'normal' CHECK (kind IN ('normal','urgent')),
  release_at timestamptz,          -- urgent slots open to everyone after this time
  UNIQUE (provider_id, starts_at)
);

CREATE TABLE appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slot_id uuid NOT NULL REFERENCES slots(id),
  patient_id uuid NOT NULL REFERENCES patients(id),
  request_id uuid REFERENCES requests(id),
  type text NOT NULL,
  status text NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed','confirmed','cancelled','done','no_show')),
  created_by text NOT NULL CHECK (created_by IN ('agent','staff')),
  created_at timestamptz NOT NULL DEFAULT now()
);
-- One live appointment per slot (stops double booking)
CREATE UNIQUE INDEX one_booking_per_slot ON appointments (slot_id) WHERE status IN ('proposed','confirmed');

CREATE TABLE procedures (
  id text PRIMARY KEY,             -- e.g. 'acl_reconstruction'
  name text NOT NULL
);

CREATE TABLE care_plan_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  procedure_id text NOT NULL REFERENCES procedures(id),
  day int NOT NULL,
  stage text NOT NULL,
  message_en text NOT NULL,
  message_fa text,
  questions jsonb NOT NULL DEFAULT '[]',
  UNIQUE (procedure_id, day)
);

CREATE TABLE patient_care (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES patients(id),
  procedure_id text NOT NULL REFERENCES procedures(id),
  surgery_date date NOT NULL,
  surgeon_id uuid REFERENCES staff(id),
  status text NOT NULL DEFAULT 'on_track' CHECK (status IN ('on_track','needs_attention','urgent','completed')),
  current_stage text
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

CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid REFERENCES requests(id),
  kind text NOT NULL CHECK (kind IN ('alert','reminder','daily_summary')),
  channel text NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  acknowledged_at timestamptz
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

CREATE TABLE agent_settings (
  agent text PRIMARY KEY CHECK (agent IN ('a1','a2','a3','a4','a5','a6')),
  enabled boolean NOT NULL DEFAULT false,
  options jsonb NOT NULL DEFAULT '{}'  -- e.g. {"auto_confirm_p4": false}
);
INSERT INTO agent_settings (agent) VALUES ('a1'),('a2'),('a3'),('a4'),('a5'),('a6');
