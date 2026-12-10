# Privacy and health data

This is a demo with fictional data. Before any real patient data:

1. Legal review in Iran (medical confidentiality and Ministry of Health rules, personal data rules). Also check sanctions rules for every foreign service used, and Mari's own obligations as a Canadian living mostly in the US.
2. A data processing agreement with every service that sees messages or voice: phone platform, Zernio, the LLM provider, hosting.
3. Check where each service stores data (country) and for how long.
4. Consent wording at the start of calls ("This call is answered by an automated assistant and recorded…") and in DMs.
5. Retention: decide and automate deletion (messages, transcripts, recordings).
6. Access: panel behind login; staff actions logged in `staff_actions`.
7. Secrets and database access: see the next section.

## Secrets and database access (before real data)

Lessons from the demo setup (2026-12-10):

- Real values go only in `.env`. `.env.example` is in git and must keep names only. Before each commit, check `git diff .env.example` shows no values.
- The demo database password was once pasted in `.env.example` (caught before commit) and seen in a chat session. Before real data: new database, new user, new strong password, never shared in chat.
- Close the public database port (Coolify "Public through TCP proxy" off). Reach the database from a laptop only through an SSH tunnel (`database/README.md`).
- Services on the same server (n8n, panel) use the internal URL (container name, port 5432), not the public one.
- Change every API key and secret used during the demo before going live.
- Seed phone numbers (+98 999 999 01xx) are not reserved for fiction. In demo mode, agents that send texts or calls (A1, A5, A6) send only to an allowlist of test numbers.

## What goes where (demo)

| Data | Stored in | Sent to |
|---|---|---|
| Call audio and transcript | phone platform, `calls` | LLM provider |
| Instagram DMs | Zernio, `messages` | LLM provider |
| Patient details | `patients` | nobody else |
| Staff alerts | `notifications` | Telegram (summary only, no full medical text) |

Never put real health data in git, logs, screenshots or the portfolio export.
