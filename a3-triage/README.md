# A3 Triage

**Job:** for each incoming event decide type, priority (P1–P4), red flags, missing details and a short summary for staff.

**Status:** not started (step 2). Red-flag list drafted.

| | |
|---|---|
| Input | `events` row (from A1, A2, A5) |
| Output | `requests` row, shape in `shared/schemas/triage.schema.json` |
| Runs on | n8n workflow `mango · clinic · a3-triage` |

## How it decides
1. Rule check with `red-flags.json` (keywords in English and Persian). A hit sets the minimum priority.
2. LLM with fixed JSON output for type, summary, missing details, suggested reply.
3. Final priority = the higher of rule and model. Never lower than a rule hit.
4. Check the story against the database and add `flags` (see `docs/priority-rules.md`, "Checking what patients tell us"): patient match, phone match, surgery on record, contradictions with recent answers. Flags never change the priority.
5. Invalid JSON from the model → P3 + `waiting_staff`, never dropped.

## LLM providers (in order)
OpenRouter → Grok → GapGPT. If one fails or times out, the next is tried. Keys live in n8n credentials, not in this repo.

## Tests
`tests/cases.jsonl`: 40 fictional messages, each `{"text":..., "expected_type":..., "expected_priority":...}`. Target: no P1/P2 missed.

`red-flags.json` is demo content and not clinically checked.
