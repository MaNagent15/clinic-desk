-- Migration 010 (2026-12-25): which pages each role may open (set on «همکاران و نقش‌ها»). Safe to run twice.
CREATE TABLE IF NOT EXISTS role_access (
  role text NOT NULL CHECK (role IN ('front_desk','surgeon','physio')),   -- admin always has every page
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
