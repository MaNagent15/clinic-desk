-- Migration 008 (2026-12-20): which text messages staff have already looked at (badge «جدید» on the SMS page and menu).
-- Adds one column; safe to run twice. schema.sql already has it.
ALTER TABLE sms_log ADD COLUMN IF NOT EXISTS seen_at timestamptz;
