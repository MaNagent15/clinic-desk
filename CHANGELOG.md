# Changelog

## 2026-12-10
- Step 1 (in progress): final schema (`appointment_types`, `callbacks`, views `queue` and `free_slots`, more checks and indexes).
- Fictional seed: staff, 20 patients, slots for −10 to +14 days, appointments, care plans, nine demo stories (P1–P4, all channels).
- `database/checks.sql` and `database/reset.sql` (reset refuses any database other than `clinic_demo`).
- Step 1 done: loaded on Coolify `clinic_demo`, all checks pass.
- `docs/privacy.md`: secrets and database access checklist before real data.

## 2026-12-09
- Folder structure for A1–A6, database, shared, panel, docs, portfolio-export.
- Base docs: architecture, contracts, priority rules, fictional clinic, privacy, test scenarios, build order.
- Draft database schema, JSON schemas, red-flag list, sample care plans.
