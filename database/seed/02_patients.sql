-- Seed 02: 20 fictional patients.
-- Phones use the 555-01xx range, which is reserved for fiction in North America.
-- Instagram usernames are made up and start with "demo_".

INSERT INTO patients (first_name, last_name, date_of_birth, phone, instagram_username, language) VALUES
  ('Olivia',  'Tremblay',  '1988-03-14', '+14165550101', 'demo_olivia_t',   'en'),
  ('Liam',    'MacDonald', '1975-07-02', '+14165550102', NULL,              'en'),
  ('Sara',    'Moradi',    '1992-11-23', '+14165550103', 'demo_sara.m',     'fa'),
  ('Noah',    'Singh',     '2001-01-30', '+14165550104', 'demo_noah_runs',  'en'),
  ('Emma',    'Gagnon',    '1966-05-09', '+14165550105', NULL,              'en'),
  ('Reza',    'Karimi',    '1959-09-17', '+14165550106', NULL,              'fa'),
  ('Ava',     'Wilson',    '1995-12-04', '+14165550107', 'demo_ava_climbs', 'en'),
  ('Lucas',   'Roy',       '1983-08-21', '+14165550108', NULL,              'en'),
  ('Maryam',  'Ahmadi',    '1979-02-11', '+14165550109', 'demo_maryam_a',   'fa'),
  ('Ethan',   'Brown',     '1990-06-27', '+14165550110', NULL,              'en'),
  ('Chloe',   'Nguyen',    '1987-10-15', '+14165550111', 'demo_chloe_ng',   'en'),
  ('Daniel',  'Kowalski',  '1970-04-03', '+14165550112', NULL,              'en'),
  ('Zahra',   'Hosseini',  '1998-07-19', '+14165550113', 'demo_zahra_h',    'fa'),
  ('Benjamin','Clarke',    '1962-03-28', '+14165550114', NULL,              'en'),
  ('Mia',     'Fortin',    '2003-09-08', '+14165550115', 'demo_mia_dance',  'en'),
  ('Arjun',   'Patel',     '1985-01-12', '+14165550116', NULL,              'en'),
  ('Grace',   'Campbell',  '1954-11-01', '+14165550117', NULL,              'en'),
  ('Kian',    'Rostami',   '1993-05-25', '+14165550118', 'demo_kian_r',     'fa'),
  ('Isabella','Rossi',     '1976-08-30', '+14165550119', NULL,              'en'),
  ('Owen',    'Murphy',    '1999-02-17', '+14165550120', 'demo_owen_m',     'en');
