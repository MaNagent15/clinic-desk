-- Seed 01: staff, appointment types, procedures, care plans.
-- Fictional clinic in Tehran (docs/clinic-profile.md). Every name is invented.

INSERT INTO staff (name, role, areas) VALUES
  ('Dr. A. Rahimi',  'surgeon',    '{knee,hip}'),
  ('Dr. L. Sadeghi', 'surgeon',    '{shoulder,hand}'),
  ('Dr. A. Mehrvar', 'surgeon',    '{foot,ankle}'),
  ('N. Bahrami',     'physio',     '{knee,hip,shoulder,hand}'),
  ('S. Javadi',      'front_desk', '{}'),
  ('M. Tavakoli',    'admin',      '{}');

INSERT INTO appointment_types (id, name, minutes, provider_role) VALUES
  ('new_consultation', 'New consultation', 30, 'surgeon'),
  ('follow_up',        'Follow-up',        15, 'surgeon'),
  ('post_op_check',    'Post-op check',    20, 'surgeon'),
  ('urgent_review',    'Urgent review',    20, 'surgeon'),
  ('physio_session',   'Physio session',   45, 'physio');

INSERT INTO procedures (id, name) VALUES
  ('acl_reconstruction',     'ACL reconstruction'),
  ('total_knee_replacement', 'Total knee replacement'),
  ('rotator_cuff_repair',    'Rotator cuff repair'),
  ('hallux_valgus',          'Hallux valgus correction');

-- Copied from a5-followup/care-plans/acl-reconstruction.json (the source of truth).
-- Demo content, not clinically checked. The other two plans come in step 6.
INSERT INTO care_plan_steps (procedure_id, day, stage, message_en, message_fa, questions) VALUES
  ('acl_reconstruction', 1,  'First day home',
   'Hi {first_name}, this is Sarv Orthopaedic Clinic checking in after your surgery yesterday. Three quick questions:',
   'سلام {first_name}، این پیام از کلینیک ارتوپدی سرو است. می‌خواهیم حال شما را بعد از جراحی دیروز بپرسیم. سه سؤال کوتاه:',
   '["pain_0_10","fever_yes_no","calf_pain_or_swelling_yes_no"]'),
  ('acl_reconstruction', 3,  'Early recovery',
   'Hi {first_name}, day 3 check-in.',
   'سلام {first_name}، پیگیری روز سوم.',
   '["pain_0_10","fever_yes_no","wound_redness_or_fluid_yes_no","calf_pain_or_swelling_yes_no"]'),
  ('acl_reconstruction', 7,  'First week',
   'Hi {first_name}, one week since surgery. How are you doing?',
   'سلام {first_name}، یک هفته از جراحی شما گذشته است. حالتان چطور است؟',
   '["pain_0_10","wound_redness_or_fluid_yes_no","doing_home_exercises_yes_no"]'),
  ('acl_reconstruction', 14, 'Stitches and physio',
   'Hi {first_name}, two weeks in. Your physio and stitches check is coming up.',
   'سلام {first_name}، دو هفته از جراحی گذشته است. نوبت فیزیوتراپی و بررسی بخیه‌ها نزدیک است.',
   '["pain_0_10","physio_booked_yes_no","anything_else_text"]'),
  ('acl_reconstruction', 30, 'One month',
   'Hi {first_name}, one month since surgery.',
   'سلام {first_name}، یک ماه از جراحی شما گذشته است.',
   '["pain_0_10","walking_without_crutches_yes_no","anything_else_text"]');
