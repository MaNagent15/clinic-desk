# Panel (admin + API)

Next.js app. Starts in step 3. Behind a password on its own subdomain in Coolify.

## Pages
- Queue: requests sorted by priority, then waiting time; take, answer, close
- Calendar: slots and appointments; confirm proposed bookings
- Conversations and calls: full history per patient, transcripts, call outcomes
- Follow-up board: each surgical patient, stage, status
- Agents: on/off and options per agent (`agent_settings`)

## API
- A1 phone tools (see `docs/contracts.md`), protected by `x-tools-secret`
- A4 scheduler logic
- Health check for monitoring

English first; Persian (RTL) later if the demo needs it.
