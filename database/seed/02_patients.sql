-- Seed 02: 20 fictional patients.
-- Phones use +98 999 999 01xx. Iran has no number range reserved for fiction,
-- so agents must never send to seed numbers: in demo mode, sending is limited
-- to an allowlist of test numbers (see HANDOFF.md).
-- Instagram usernames are made up and start with "demo_".

INSERT INTO patients (first_name, last_name, date_of_birth, phone, instagram_username, language) VALUES
  ('Emily',   'Clarke',    '1988-03-14', '+989999990101', 'demo_emily_c',      'en'),
  ('Ali',     'Mohammadi', '1975-07-02', '+989999990102', NULL,                'fa'),
  ('Sara',    'Moradi',    '1992-11-23', '+989999990103', 'demo_sara.m',       'fa'),
  ('Nima',    'Sadri',     '2001-01-30', '+989999990104', 'demo_nima_runs',    'fa'),
  ('Fatemeh', 'Jafari',    '1966-05-09', '+989999990105', NULL,                'fa'),
  ('Reza',    'Karimi',    '1959-09-17', '+989999990106', NULL,                'fa'),
  ('Parisa',  'Nouri',     '1995-12-04', '+989999990107', 'demo_parisa_climbs','fa'),
  ('Hamed',   'Rezaei',    '1983-08-21', '+989999990108', NULL,                'fa'),
  ('Maryam',  'Ahmadi',    '1979-02-11', '+989999990109', 'demo_maryam_a',     'fa'),
  ('Babak',   'Ebrahimi',  '1990-06-27', '+989999990110', NULL,                'fa'),
  ('Leila',   'Hashemi',   '1987-10-15', '+989999990111', 'demo_leila_h',      'fa'),
  ('Mehdi',   'Kazemi',    '1970-04-03', '+989999990112', NULL,                'fa'),
  ('Zahra',   'Hosseini',  '1998-07-19', '+989999990113', 'demo_zahra_h',      'fa'),
  ('Behrouz', 'Salehi',    '1962-03-28', '+989999990114', NULL,                'fa'),
  ('Ava',     'Farahani',  '2003-09-08', '+989999990115', 'demo_ava_dance',    'fa'),
  ('Arash',   'Ghasemi',   '1985-01-12', '+989999990116', NULL,                'fa'),
  ('Mahin',   'Abbasi',    '1954-11-01', '+989999990117', NULL,                'fa'),
  ('Kian',    'Rostami',   '1993-05-25', '+989999990118', 'demo_kian_r',       'fa'),
  ('Shirin',  'Navabi',    '1976-08-30', '+989999990119', NULL,                'fa'),
  ('Daniel',  'Walker',    '1999-02-17', '+989999990120', 'demo_daniel_w',     'en');
