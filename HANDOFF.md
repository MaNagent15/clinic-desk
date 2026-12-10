# HANDOFF

Last update: 2026-12-10

## Where we are

Step 0 done (structure and base docs).
Step 1 (database) in progress: schema, seed and checks are written and pass on PGlite (in-memory Postgres 16). See `database/README.md`.

To finish step 1:
1. Mari creates `clinic_demo` on Coolify and puts `DATABASE_URL` in `.env`.
2. Load schema + seed and run `database/checks.sql` on the real database.
3. Mari creates the private GitHub repo `clinic-desk`; commit and push.

## Change of target (2026-12-10)

The demo will now be tested with an Iranian phone number, for a clinic in Iran. The docs and seed still describe the Ontario clinic. Before step 2, agree with Mari and then update:
- `docs/clinic-profile.md`: city, Tehran time (`Asia/Tehran`), work week (Saturday–Wednesday/Thursday), hours, provider names.
- Emergency wording: 115 (ambulance) instead of 911, in `docs/priority-rules.md`, `a3-triage/red-flags.json`, `shared/prompts/`.
- Language: Persian first.
- Seed: +98 phone format, Iranian fictional names, slots on Iranian working days.
- Services: phone platform with an Iranian number, SMS provider, staff alerts (Telegram is filtered in Iran).
- `docs/privacy.md`: Iranian rules instead of PHIPA/PIPEDA; check sanctions rules for the services used (Mari is Canadian and mostly in the US).

## Open decisions (Mari)

- Phone platform: Vapi or Retell.
- Canadian phone number (monthly cost).
- Bookings: always staff-approved, or auto-confirm for P4?
- Patient languages for the demo: English only first, Persian later?
- `agent-creator/` is untracked: add it to `.gitignore`?

## Notes

- Red-flag list and care plans are demo content, not clinically checked. A clinician at the real clinic must review them before any real use.
- Schema changes in step 1: added `appointment_types`, `callbacks`, views `queue` and `free_slots`; type and channel checks on `events` and `requests`; `requests.suggested_reply` and `model_confidence` (from `docs/contracts.md`); request status `waitlist`.
