-- DANGER: deletes every table and row in the public schema.
-- Only for the demo database clinic_demo. Never run it anywhere else.
-- After this, load schema.sql and the seed files again.

DO $$
BEGIN
  IF current_database() <> 'clinic_demo' THEN
    RAISE EXCEPTION 'reset.sql only runs on clinic_demo (this is %)', current_database();
  END IF;
END $$;

DROP SCHEMA public CASCADE;
CREATE SCHEMA public;
