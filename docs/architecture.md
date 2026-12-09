# Architecture

Every channel writes the same kind of record (an event). Each agent does one job and talks to the others only through the database and the JSON shapes in `contracts.md`.

```
Call ───────► [A1 Phone, real-time] ─┐                         ┌─► [A4 Scheduler] ─► appointments
Instagram DM ► [A2 Zernio + n8n] ─────┼─► events ─► [A3 Triage] ─► requests ─┤
                                      │                         └─► [A6 Notify] ─► staff (Telegram/SMS)
            [A5 Follow-up] ◄─ schedule ─► checkins ─► A3 (red flags)
                     all ◄──► Postgres clinic_demo ◄──► panel (Next.js admin + API)
```

## Who runs where

| Agent | Runs on | Why |
|---|---|---|
| A1 Phone | Vapi or Retell; tools served by `panel/` API | Voice needs answers under ~500 ms. n8n is too slow for in-call tools |
| A2 Instagram | Zernio webhook → n8n workflow | No real-time need; n8n is enough |
| A3 Triage | n8n workflow, LLM with fixed JSON output + fixed red-flag list | Rules first, model second |
| A4 Scheduler | `panel/` API code | Must be exact and testable; no LLM |
| A5 Follow-up | n8n schedule workflow | Timed messages |
| A6 Notify | n8n workflow | Same pattern as MangoRope `util-notify` |

## Flow of one request

1. A channel receives a message or call and writes an `event` (and `messages` or `calls`).
2. A3 reads the event and writes a `request`: type, priority, red flags, missing fields.
3. P1 → reply "call 911" + A6 alert. No booking.
4. P2 → A6 alert + A4 offers a same-day urgent slot or a staff call-back.
5. P3/P4 → A4 proposes a slot; staff confirm in the panel (unless auto-confirm is on).
6. Every step is logged in `staff_actions` or `events`, so the panel can show the full story.

## Turning agents on and off

Each agent reads its row in `agent_settings` (`enabled`, options). Off means: the channel still records the message, but no automatic reply. Staff see it in the queue.
