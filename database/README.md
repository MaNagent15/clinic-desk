# Database (clinic_demo)

Postgres on the Coolify server, database `clinic_demo`, own user (not the MangoRope user). Fictional data only.

## Files

| File | What |
|---|---|
| `schema.sql` | Tables, indexes, views `queue`, `free_slots`, `patient_downgrades`, default `agent_settings` (all agents off) |
| `seed/01_setup.sql` | Staff, appointment types, procedures, ACL care plan |
| `seed/02_patients.sql` | 20 fictional patients (phones +98 999 999 01xx; never send to them) |
| `seed/03_slots.sql` | Slots from 10 days ago to 14 days ahead; Friday closed, Thursday half day (Tehran time) |
| `seed/05_patient_files.sql` | Sample intake forms and two generated fictional files (a PDF and an image) for two seed patients |
| `seed/04_activity.sql` | Appointments, care plans, check-ins, conversations, calls, requests, alerts |
| `migrations/` | Changes for a database loaded earlier (`001_safety.sql` 2026-12-12; `002_foot_surgeon.sql`, `003_persian_names.sql` 2026-12-13; `004_persian_labels.sql` 2026-12-16: Persian names for staff, procedures and stages, Instagram username in `queue`, Persian provider in `free_slots`; `006_patient_intake.sql` 2026-12-20: intake form, uploaded documents (bytea), upload links, document log; `005_staff_takeover.sql` 2026-12-16: `conversations.staff_owner` and `staff_taken_at`; `008_sms_seen.sql` 2026-12-20: `sms_log.seen_at`; `007_sms_and_links.sql` 2026-12-20: appointment history, private appointment link, SMS log and attempts, status `expired`, `patient_confirmed_at`; all add only and are safe to run twice). `schema.sql` already has them |
| `demo/refresh.mjs` | Moves the demo to today without a full reload: deletes activity (requests, messages, calls, appointments, slots, care) and every non-seed patient, then loads seed 03 and 04 again in one transaction, then runs `checks.sql`. Keeps staff, procedures, the 20 seed patients and the agent switches. `node database/demo/refresh.mjs` |
| `demo/deploy-n8n.mjs` | Builds the n8n workflow `mango · clinic · demo-refresh` (every day 06:30 Tehran, and on demand by webhook). **Not deployed yet**: it wipes the demo every morning, so it needs Mari's OK first |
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

Fictional clinic in Tehran. Patient and staff text is Persian, except English-speaking patients.

| Patient | Channel | Priority | Shows |
|---|---|---|---|
| Parisa Nouri | follow-up | P2 | Day-3 fever after ACL surgery; staff alert; care status `urgent` |
| Sara Moradi | Instagram | P3 | Knee consult; slot proposed by the agent |
| Babak Ebrahimi | phone, 02:00 | P3 | Night call; slot proposed |
| Leila Hashemi | phone | P3 | Dropped call; text sent; call-back open |
| Mehdi Kazemi | phone | P1 | Chest pain; "call 115"; alert acknowledged; closed |
| Kian Rostami | SMS | P4 | Reschedule request |
| Arash Ghasemi | web | P4 | Billing complaint, assigned to admin |
| Ava Farahani | Instagram | P4 | Message older than 24 hours; staff only |
| Emily Clarke | Instagram (English) | P4 | Opening hours; answered and closed |
| Ali Mohammadi | phone | P2 → P3 | Says fever after surgery; no surgery on record (flag `no_surgery_on_record`); staff called back and lowered it with a reason |
| Nima Sadri | — | — | ACL surgery yesterday; day-1 message not sent yet (A5 test 1) |

## Notes

- `one_booking_per_slot` blocks a second live booking for a slot. `done` and `no_show` also hold the slot; `cancelled` frees it.
- `events` has `UNIQUE (channel, source_ref)` so a repeated webhook makes one event.
- `requests.flags`: A3 notes for staff when details do not match the database. Staff priority changes keep `original_priority`, who, why and when (`docs/priority-rules.md`).
- Surgeon slots are 30 minutes; 15- and 20-minute types use a 30-minute slot. Two urgent slots per surgeon per day: 14:00 and 14:30 held until 12:00; Thursday 12:00 and 12:30 held until 11:00.
- Clinic hours are a placeholder. To change them, edit `seed/03_slots.sql` and `checks.sql`, then reload.
- Only the ACL care plan has steps. Total knee and rotator cuff plans come in step 6.

## Test status

- 2026-12-10: schema + seed + checks pass on PGlite (Postgres 16.4 in memory).
- 2026-12-10: Ontario version loaded on Coolify `clinic_demo` (Postgres 17.12): all checks passed.
- 2026-12-10: Tehran version passes on PGlite for every day of the week (03:00, 10:00, 21:00).
- 2026-12-10: Tehran version loaded on Coolify `clinic_demo` (reset + load in one transaction): all checks passed. 20 patients, 750 slots, 16 appointments, 9 requests.
- 2026-12-10: reloaded with flags and staff priority changes: all checks passed. 10 requests (8 open).
