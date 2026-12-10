# Clinic Desk — guidance for Claude Code

Demo of a smart front desk for a fictional orthopaedic clinic in Tehran, Iran (Persian first, English second). Built from separate agents (A1–A6) around one Postgres database and one admin panel. Owner: Mari (talk in Persian unless she writes English; write files in plain English).

## Always

- Fictional data only. Never ask for, store or paste real patient data. The real clinic we demo for gives us no access to its data.
- Agents never give medical advice or a diagnosis. Emergency → "Please call 115 now" ("لطفاً همین الان با اورژانس ۱۱۵ تماس بگیرید") + immediate staff alert. Red-flag lists live in `a3-triage/red-flags.json`, not only in prompts.
- A human decides: bookings are proposals until staff confirm, unless `agent_settings` says otherwise.
- No secrets in git. Real values go in `.env` (ignored); `.env.example` has names only.
- Confirm each step with Mari before doing it. Work inside this folder only. `agent-creator/` is Mari's separate toolkit: do not edit it unless she asks.
- Each agent folder has its own README (job, input, output, settings, how to test). Update it when the agent changes.
- After each finished step: update `HANDOFF.md` and `CHANGELOG.md`, commit, push.

## Where things are

- Build order and current step: `docs/build-order.md`, `HANDOFF.md`
- Shared shapes (event, triage, booking, tool APIs): `docs/contracts.md`, `shared/schemas/`
- Priorities P1–P4: `docs/priority-rules.md`
- Database: `database/schema.sql`
- Fictional clinic: `docs/clinic-profile.md`
- Health-data rules: `docs/privacy.md`

## Services

- n8n: `n8n.mangorope.ir` (shared with MangoRope). Name workflows `mango · clinic · <agent>`.
- Postgres on the same Coolify server: database `clinic_demo`, own user.
- Instagram DMs: Zernio API (`docs.zernio.com`).
- Phone: for the demo, Vapi or Retell with a foreign number or web call (Mari decides). An Iranian number needs an Iranian SIP provider and a legal check first.
