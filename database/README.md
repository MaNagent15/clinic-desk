# Database (clinic_demo)

Postgres on the Coolify server, database `clinic_demo`, own user (not the MangoRope user). Fictional data only.

## Files

| File | What |
|---|---|
| `schema.sql` | Tables, indexes, views `queue` and `free_slots`, default `agent_settings` (all agents off) |
| `seed/01_setup.sql` | Staff, appointment types, procedures, ACL care plan |
| `seed/02_patients.sql` | 20 fictional patients (phones in the fictional 555-01xx range) |
| `seed/03_slots.sql` | Weekday slots from 10 days ago to 14 days ahead |
| `seed/04_activity.sql` | Appointments, care plans, check-ins, conversations, calls, requests, alerts |
| `checks.sql` | SQL checks; ends with the notice `all checks passed` |
| `reset.sql` | Drops everything. Refuses to run on any database other than `clinic_demo` |

Seed dates are relative to the day the seed runs, so the demo always looks current. Reload (reset + schema + seed) to move the demo to today.

## Connect

- From a laptop (demo): Coolify public port (TCP proxy) `5433`, in `.env` as `DATABASE_URL=postgres://clinic_app:<password>@<server-ip>:5433/clinic_demo`.
- From n8n and other services on the same server: the internal URL (container name, port 5432).
- Safer, and required before real data: public port off, SSH tunnel:
  1. On the server, once: `docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' <container-name>`
  2. On the laptop, keep open: `ssh -N -L 5433:<container-ip>:5432 root@<server-ip>`
  3. In `.env`: `...@localhost:5433/clinic_demo`

## Load

`04_activity.sql` uses session helper functions, so run all seed files in one `psql` call:

```
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f schema.sql \
  -f seed/01_setup.sql -f seed/02_patients.sql -f seed/03_slots.sql -f seed/04_activity.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f checks.sql
```

Start again: `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f reset.sql`, then load.

## Demo stories in the seed

| Patient | Channel | Priority | Shows |
|---|---|---|---|
| Ava Wilson | follow-up | P2 | Day-3 fever after ACL surgery; staff alert; care status `urgent` |
| Sara Moradi | Instagram (Persian) | P3 | Knee consult; slot proposed by the agent |
| Ethan Brown | phone, 02:00 | P3 | Night call; slot proposed |
| Chloe Nguyen | phone | P3 | Dropped call; text sent; call-back open |
| Daniel Kowalski | phone | P1 | Chest pain; "call 911"; alert acknowledged; closed |
| Kian Rostami | SMS | P4 | Reschedule request |
| Arjun Patel | web | P4 | Billing complaint, assigned to admin |
| Mia Fortin | Instagram | P4 | Message older than 24 hours; staff only |
| Olivia Tremblay | Instagram | P4 | Opening hours; answered and closed |
| Noah Singh | — | — | ACL surgery yesterday; day-1 message not sent yet (A5 test 1) |

## Notes

- `one_booking_per_slot` blocks a second live booking for a slot. `done` and `no_show` also hold the slot; `cancelled` frees it.
- `events` has `UNIQUE (channel, source_ref)` so a repeated webhook makes one event.
- Surgeon slots are 30 minutes; 15- and 20-minute types use a 30-minute slot. Two urgent slots (13:00, 13:30) per surgeon per day, held for P2 until 12:00.
- Only the ACL care plan has steps. Total knee and rotator cuff plans come in step 6.

## Test status

- 2026-12-10: schema + seed + checks pass on PGlite (Postgres 16.4 in memory).
- 2026-12-10: loaded on Coolify `clinic_demo` (Postgres 17.12): all checks passed. 20 patients, 798 slots, 16 appointments, 9 requests.
