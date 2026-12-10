# A1 Phone (real-time)

**Job:** answer every call 24/7, find out who is calling and why, propose or book a slot during the call, and make sure no call is lost: dropped or missed calls get a text back and a callback in the queue.

**Status:** not started (step 5). Platform not chosen yet.

| | |
|---|---|
| Input | Phone call (demo: foreign number or web call; see below) |
| Output | `calls` row, `events` row, maybe `appointments` / callback |
| Runs on | Vapi or Retell (voice, speech-to-text, LLM, text-to-speech) |
| Tools | HTTP tools in `panel/` API (see `docs/contracts.md`), under 500 ms each |
| Triage | Simple in-call red-flag check for P1 (115). Full A3 triage runs on the transcript after the call |

## Choosing the platform (Mari)
Compare on: Persian speech quality (speech-to-text and voice), latency, price per minute, data storage location and a data processing agreement, call recording on/off, end-of-call webhook. Write the decision and reasons here.

Iranian number: needs an Iranian VoIP provider that gives a number with a SIP trunk, connected to the voice platform. Check first: SIP calls between Iran and the platform may be blocked or slow, and sanctions rules may forbid it. For the demo, use a foreign number or a web call.

## Files to add in step 5
- `assistant.json`: exported assistant settings (no keys)
- `prompt.md`: the call script, built on `shared/prompts/common-rules.md`
- `tools.md`: tool list with examples
- `tests/`: results of the A1 scenarios in `docs/test-scenarios.md`

## Rules
- First sentence says it is an automated assistant and whether the call is recorded.
- Ends every call with a clear next step (booked, proposed, someone will call you).
