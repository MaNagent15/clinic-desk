# Database (clinic_demo)

Postgres on the Coolify server, database `clinic_demo`, own user (not the MangoRope user).

- `schema.sql`: draft from step 0. Step 1 finalizes it.
- `seed/`: fictional data only (see `docs/clinic-profile.md`). Step 1 writes it.

Load: `psql "$DATABASE_URL" -f schema.sql`, then the seed files in order.
