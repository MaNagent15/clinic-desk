# Clinic Desk

A smart front desk for an orthopaedic clinic, built from small agents that each do one job and share one database.

Status: demo and test stage. All data is fictional. No real patient data, no real clinic systems.

## The agents

| Folder | Agent | Job |
|---|---|---|
| `a1-phone/` | A1 Phone (real-time) | Answers every call 24/7, books in the call, texts back missed calls |
| `a2-instagram/` | A2 Instagram DM | Reads and answers Instagram DMs through Zernio |
| `a3-triage/` | A3 Triage | Request type, priority P1–P4, red flags |
| `a4-scheduler/` | A4 Scheduler | Picks slots by priority and waiting time (plain code, no LLM) |
| `a5-followup/` | A5 Post-surgery follow-up | Day 1/3/7/14/30 check-ins, where each patient is now |
| `a6-notify/` | A6 Notify | Tells staff about P1/P2 and red flags at once; daily summary |

Shared parts:

| Folder | What |
|---|---|
| `database/` | Postgres schema and fictional seed data (`clinic_demo`) |
| `shared/` | JSON schemas and prompt rules every agent uses |
| `panel/` | Admin panel + API (Next.js): queue, calendar, conversations, calls, follow-up board, agent on/off |
| `docs/` | Architecture, contracts, priority rules, privacy, test scenarios, build order |
| `portfolio-export/` | What goes back to the MangoRope site as a case study |
| `agent-creator/` | Mari's meta-agent toolkit for Claude Code agents (separate; not part of the runtime) |

Start with `docs/build-order.md`.
