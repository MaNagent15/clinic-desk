-- Migration 005 (2026-12-16): a colleague can take over an Instagram conversation.
-- While staff_owner is set, the Instagram assistant (A2) stays silent in that chat, except for the 115 reply to a danger sign.
-- Adds two columns; deletes nothing; safe to run twice. schema.sql already has it.

ALTER TABLE conversations ADD COLUMN IF NOT EXISTS staff_owner uuid REFERENCES staff(id);
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS staff_taken_at timestamptz;
