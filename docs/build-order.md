# Build order

One step at a time. Each step ends with tests, an updated HANDOFF.md, and a commit.

| Step | What | Done when |
|---|---|---|
| 0 | Structure and base docs | ✅ 2026-12-09 |
| 1 | `database/`: final schema + fictional seed on `clinic_demo` | ✅ 2026-12-10 (Tehran seed) |
| 2 | `a3-triage/`: rules + LLM, 40 test cases | ✅ 2026-12-10, 0 P1/P2 missed (on Groq; re-run on OpenRouter) |
| 3 | `a4-scheduler/` + `panel/` first version (queue, calendar, tools API) | ✅ 2026-12-10 (local; Coolify deploy pending) |
| 3b | Panel v2, stages 1–2 (`docs/panel-v2-plan.md`): safety fixes, new look, inbox, live phone screen with simulator | Planned 2026-12-10; waiting for Mari |
| 4 | `a2-instagram/`: Zernio webhook → n8n → A3 → reply, plus approved answers and keyword replies (panel v2, stage 3) | A2 scenarios pass on a test Instagram account |
| 5 | `a1-phone/`: assistant + tools, English first | A1 scenarios pass; latency target met |
| 6 | `a5-followup/` + `a6-notify/` + follow-up board | A5/A6 scenarios pass |
| 7 | `portfolio-export/` package for the MangoRope site | Package complete, fictional data only |

## Setup Mari does before step 1
1. Private GitHub repo `clinic-desk`; push this folder.
2. Coolify: database `clinic_demo` with its own user; put the URL in `.env`.
3. Zernio account; connect a test Instagram Business account; API key + webhook secret in `.env`.
4. Choose Vapi or Retell, and a foreign number or web call for the demo (before step 5).
5. A Telegram chat for staff alerts (before step 6).
