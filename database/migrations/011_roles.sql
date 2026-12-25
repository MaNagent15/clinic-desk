-- Migration 011 (2026-12-25): roles become a table, so staff can add their own roles (with their own page access).
-- The four built-in roles keep their keys. Safe to run twice. schema.sql has the same.
CREATE TABLE IF NOT EXISTS roles (
  key text PRIMARY KEY,                       -- admin, front_desk, surgeon, physio, or r_xxxxxx for a role made in the panel
  label text NOT NULL,                        -- shown in Persian
  builtin boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO roles (key, label, builtin) VALUES
  ('admin', 'مدیر', true), ('front_desk', 'پذیرش', true), ('surgeon', 'جراح', true), ('physio', 'فیزیوتراپ', true)
ON CONFLICT (key) DO NOTHING;

ALTER TABLE staff DROP CONSTRAINT IF EXISTS staff_role_check;
ALTER TABLE role_access DROP CONSTRAINT IF EXISTS role_access_role_check;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'staff_role_fk') THEN
    ALTER TABLE staff ADD CONSTRAINT staff_role_fk FOREIGN KEY (role) REFERENCES roles(key);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'role_access_role_fk') THEN
    ALTER TABLE role_access ADD CONSTRAINT role_access_role_fk FOREIGN KEY (role) REFERENCES roles(key) ON DELETE CASCADE;
  END IF;
END $$;
