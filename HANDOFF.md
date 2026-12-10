# HANDOFF

Last update: 2026-12-10

## Where we are

Step 0 done (structure and base docs).
Step 1 done (2026-12-10): schema + fictional seed + checks. See `database/README.md`.
GitHub: `MaNagent15/clinic-desk`. `.env` has `DATABASE_URL` (Coolify public TCP proxy, port 5433).

The demo now targets a fictional clinic in Tehran (Mari, 2026-12-10). Docs, prompts and seed are switched:
- Tehran time, Saturday–Thursday (Thursday half day), Friday closed.
- Hours are a placeholder: Saturday–Wednesday 09:00–17:00, Thursday 09:00–13:00.
- Persian first, English second. Emergency: 115. Staff alerts: Telegram.
- The Tehran seed is loaded on Coolify `clinic_demo`; all checks pass.

Added (2026-12-10): checking what patients tell us (`docs/priority-rules.md`). A3 adds `flags` (never changes priority); staff can lower a priority only with a reason; `patient_downgrades` view. Passes on PGlite. **Not yet on Coolify**: needs Mari's OK to reset + reload.

Next: step 2 (A3 triage).

## Open decisions (Mari)

- Clinic hours (placeholder now).
- Phone for the demo: Vapi or Retell; foreign number or web call. An Iranian number needs an Iranian SIP provider plus a legal check.
- Bookings: always staff-approved, or auto-confirm for P4?
- `agent-creator/` is untracked: add it to `.gitignore`?

## Must do before agents send anything

- Seed phones (+98 999 999 01xx) are not reserved for fiction. A1, A5 and A6 send only to an allowlist of test numbers in demo mode (add the setting in step 5/6).

## Notes

- Red-flag list and care plans are demo content, not clinically checked. A clinician at the real clinic must review them before any real use.
- Sanctions: Mari is Canadian and mostly in the US; the clinic is in Iran. Legal check before any real use or contract (`docs/privacy.md`).
- Telegram is filtered in Iran; staff need a working connection for alerts.
