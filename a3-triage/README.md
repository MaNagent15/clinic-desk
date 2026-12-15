# A3 Triage

**Job:** for each incoming event decide type, priority (P1–P4), red flags, missing details and a short summary for staff.

**Status:** live in n8n (step 2, 2026-12-10). Webhook `POST /webhook/clinic-a3-triage`, header `x-clinic-secret`.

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
| # | Provider | Model | n8n credential |
|---|---|---|---|
| 1 | Groq | `openai/gpt-oss-120b` (fast; first since 2026-12-14: OpenRouter had no credit and cost 1–5 s per message) | `Groq account` |
| 2 | OpenRouter | `anthropic/claude-fable-5.2` (most accurate; move back to #1 when it has credit) | `OpenRouter` |
| 3 | GapGPT | `claude-fable-5-2` | `GapGpt` |

If one fails or times out (45 s), the next is tried. If all fail: rules only, priority at least P3, summary starts with «⚠ بررسی خودکار انجام نشد». Keys live in n8n credentials, not in this repo. Models and URLs: `workflow/config.json`.

## Files
| File | What |
|---|---|
| `red-flags.json` | Keyword rules (P1/P2), Persian and English |
| `rules.js` | Rule check: Persian normalisation, word endings, negation («تب ندارم», "no fever") |
| `prompt.md` | LLM instructions |
| `workflow/config.json` | Workflow name, webhook, providers, models, n8n credential ids |
| `workflow/build.mjs` | Builds the n8n workflow JSON (`workflow/a3-triage.json`) |
| `workflow/deploy.mjs` | Creates or updates the workflow through the n8n API and publishes it |
| `tests/cases.jsonl` | 40 fictional messages with expected results |
| `tests/run-rules.mjs` | Rules alone, offline |
| `tests/run-workflow.mjs` | All cases against the live workflow (`dry_run`, nothing saved) |
| `tests/try.mjs` | Send one message and see the result |

## Input (webhook body)
```json
{ "channel": "instagram", "text": "...", "phone": "+98...", "instagram_username": "...",
  "patient_id": "uuid", "event_id": "uuid", "conversation_id": "uuid", "source_ref": "provider id",
  "language": "fa", "dry_run": true }
```
`channel` and `text` (or `event_id`) are required. `dry_run: true` answers without saving. Otherwise A3 writes `events` and `requests`; a repeated `source_ref` is answered `duplicate` and not triaged again.

## Deploy and test
```
node a3-triage/workflow/deploy.mjs          # after any change in this folder
node a3-triage/tests/run-rules.mjs          # offline
node a3-triage/tests/run-workflow.mjs       # live, about 5 minutes
node a3-triage/tests/try.mjs "متن پیام"      # one message; add --save to put it in the queue
```

## Test results
- 2026-12-10 (`tests/results-2026-12-10.md`): **P1/P2 missed 0 of 20.** Priority 38/40, type 38/40, flags 3/3, over-triage 0. All answers from Groq: OpenRouter had no credit, GapGPT answered "Forbidden" after a few calls. Re-run on OpenRouter when it has credit.

## Known limits
- Staff alerts for P1/P2 come in step 6 (A6). Until then a saved P1/P2 has no `notifications` row.
- Keyword rules miss spoken forms not in the list; the LLM catches them. Without any LLM, those messages get P3.

`red-flags.json` is demo content and not clinically checked.
