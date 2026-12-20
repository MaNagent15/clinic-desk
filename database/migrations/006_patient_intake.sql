-- Migration 006 (2026-12-20): patient file (intake form + uploaded documents) and expiring upload links.
-- Adds tables only; deletes nothing; safe to run twice. schema.sql already has it.
-- Files are kept in the database (bytea, 10 MB each) so they are backed up with the rest and survive redeploys.

CREATE TABLE IF NOT EXISTS patient_intake (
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

CREATE TABLE IF NOT EXISTS patient_documents (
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
CREATE INDEX IF NOT EXISTS patient_documents_by_patient ON patient_documents (patient_id, uploaded_at DESC);

CREATE TABLE IF NOT EXISTS patient_upload_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,                    -- random, 32 characters; the link is /intake/<token>
  created_by uuid REFERENCES staff(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);

-- Who saw or sent what (patient uploads, staff views, reviews). Kept even if the file is deleted.
CREATE TABLE IF NOT EXISTS document_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL,
  document_id uuid,
  actor text NOT NULL,                           -- 'patient' or 'staff'
  staff_id uuid REFERENCES staff(id),
  action text NOT NULL,                          -- upload, view, review, delete, link_created, intake_saved
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS document_log_by_patient ON document_log (patient_id, at DESC);
