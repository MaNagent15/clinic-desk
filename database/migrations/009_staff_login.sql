-- Migration 009 (2026-12-25): which staff appear in the short name list on the login page.
-- Adds one column; safe to run twice. schema.sql and seed/01_setup.sql have it too.
ALTER TABLE staff ADD COLUMN IF NOT EXISTS login_pick boolean NOT NULL DEFAULT false;
UPDATE staff SET login_pick = true
 WHERE active AND (name = 'M. Tavakoli' OR name = 'S. Javadi' OR name = 'Dr. A. Mehrvar');
