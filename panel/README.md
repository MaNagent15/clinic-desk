# Panel (admin + API)

Next.js app. Starts in step 3. Behind a password on its own subdomain in Coolify.

## Pages
- Queue: requests sorted by priority, then waiting time; take, answer, close. Shows A3 flags and how often staff lowered this patient's priority before. Staff can change a priority only with a reason (kept in `requests.original_priority`, `priority_changed_*`).
- Calendar: slots and appointments; confirm proposed bookings
- Conversations and calls: full history per patient, transcripts, call outcomes
- Follow-up board: each surgical patient, stage, status
- Agents: on/off and options per agent (`agent_settings`)

## API
- A1 phone tools (see `docs/contracts.md`), protected by `x-tools-secret`
- A4 scheduler logic
- Health check for monitoring

Persian (RTL) first, English second.
