# HANDOFF

Last update: 2026-12-10 (panel v2 plan saved)

## Where we are

Step 0 done (structure and base docs).
Step 1 done (2026-12-10): schema + fictional seed + checks. See `database/README.md`.
GitHub: `MaNagent15/clinic-desk`. `.env` has `DATABASE_URL` (Coolify public TCP proxy, port 5433).

The demo now targets a fictional clinic in Tehran (Mari, 2026-12-10). Docs, prompts and seed are switched:
- Tehran time, Saturday–Thursday (Thursday half day), Friday closed.
- Hours are a placeholder: Saturday–Wednesday 09:00–17:00, Thursday 09:00–13:00.
- Persian first, English second. Emergency: 115. Staff alerts: Telegram.
- The Tehran seed is loaded on Coolify `clinic_demo`; all checks pass.

Added (2026-12-10): checking what patients tell us (`docs/priority-rules.md`). A3 adds `flags` (never changes priority); staff can lower a priority only with a reason; `patient_downgrades` view. Loaded on Coolify `clinic_demo`; all checks pass.

Step 2 done (2026-12-10): A3 triage live in n8n as `mango · clinic · a3-triage` (webhook `clinic-a3-triage`). 40 tests: 0 P1/P2 missed. See `a3-triage/README.md`.

Step 3 done (2026-12-10): A4 scheduler (`panel/lib/scheduler.js`, 14/14 tests) and panel first version (queue, request page, calendar, agents, A1 tools API). Runs locally on http://localhost:3100 against Coolify `clinic_demo`. `.env` now has `PANEL_PASSWORD` and `PHONE_TOOLS_SECRET` (generated).

**Panel v2 plan (2026-12-10): read `docs/panel-v2-plan.md` first.** Approved, nothing built yet. Waiting for Mari to say "continue". Five stages: (1) fix bugs that can lose or double-book a patient, (2) new look, unified inbox, live phone screen with a simulator, (3) smart Instagram with approved answers and keyword replies, (4) real phone, (5) follow-up and manager view. Decided by Mari: panel stays local for now; phone line from Javantel for now; Instagram through Zernio.

Coolify deploy of the panel is on hold (Mari wants it local for now).

## Open decisions (Mari)

- Panel v2: see "To decide" in `docs/panel-v2-plan.md` (look, voice assistant, switchboard, migration on Coolify, alerts beyond Telegram).
- Panel on Coolify: on hold; later create the app and pick a domain (`panel/README.md`, "Deploy on Coolify").

- OpenRouter has no credit ("Payment required"): add credit, then re-run `a3-triage/tests/run-workflow.mjs`. Until then A3 runs on Groq.
- GapGPT answered "Forbidden" after a few calls: check credit or rate limit in the GapGPT panel.

- Clinic hours (placeholder now).
- Phone: line from Javantel for now (Mari, 2026-12-10). Questions for their sales team are in `docs/panel-v2-plan.md`. Voice assistant: Vapi recommended, not confirmed. Sanctions advice before paying anything.
- Bookings: always staff-approved, or auto-confirm for P4?
- `agent-creator/` is untracked: add it to `.gitignore`?

## Must do before agents send anything

- Seed phones (+98 999 999 01xx) are not reserved for fiction. A1, A5 and A6 send only to an allowlist of test numbers in demo mode (add the setting in step 5/6).

## Notes

- Red-flag list and care plans are demo content, not clinically checked. A clinician at the real clinic must review them before any real use.
- Sanctions: Mari is Canadian and mostly in the US; the clinic is in Iran. Legal check before any real use or contract (`docs/privacy.md`).
- Telegram is filtered in Iran; staff need a working connection for alerts.
