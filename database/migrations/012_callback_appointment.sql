-- Migration 012 (2026-12-25): a call-back can belong to an appointment (patient did not confirm), one per appointment.
-- Safe to run twice. schema.sql has the same. (The waiting-list migration is now 013.)
ALTER TABLE callbacks ADD COLUMN IF NOT EXISTS appointment_id uuid REFERENCES appointments(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS callbacks_one_per_appointment ON callbacks (appointment_id) WHERE appointment_id IS NOT NULL;
