-- Fictional seed patients get Persian names; the Latin spelling moves to *_en. Safe to run twice.
ALTER TABLE patients ADD COLUMN IF NOT EXISTS first_name_en text;
ALTER TABLE patients ADD COLUMN IF NOT EXISTS last_name_en text;
UPDATE patients p SET first_name_en = v.ef, last_name_en = v.el, first_name = v.ff, last_name = v.fl
FROM (VALUES
  ('Emily','Clarke','امیلی','کلارک'),
  ('Ali','Mohammadi','علی','محمدی'),
  ('Sara','Moradi','سارا','مرادی'),
  ('Nima','Sadri','نیما','صدری'),
  ('Fatemeh','Jafari','فاطمه','جعفری'),
  ('Reza','Karimi','رضا','کریمی'),
  ('Parisa','Nouri','پریسا','نوری'),
  ('Hamed','Rezaei','حامد','رضایی'),
  ('Maryam','Ahmadi','مریم','احمدی'),
  ('Babak','Ebrahimi','بابک','ابراهیمی'),
  ('Leila','Hashemi','لیلا','هاشمی'),
  ('Mehdi','Kazemi','مهدی','کاظمی'),
  ('Zahra','Hosseini','زهرا','حسینی'),
  ('Behrouz','Salehi','بهروز','صالحی'),
  ('Ava','Farahani','آوا','فراهانی'),
  ('Arash','Ghasemi','آرش','قاسمی'),
  ('Mahin','Abbasi','مهین','عباسی'),
  ('Kian','Rostami','کیان','رستمی'),
  ('Shirin','Navabi','شیرین','نوابی'),
  ('Daniel','Walker','دنیل','واکر')
) AS v(ef, el, ff, fl)
WHERE p.first_name = v.ef AND p.last_name = v.el AND p.phone LIKE '+98999999%';
