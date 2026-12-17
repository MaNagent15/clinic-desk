# A2 Instagram DM (Zernio)

**Job:** read Instagram DMs, answer simple questions, collect details and propose a slot. Anything unclear goes to staff.

**Status:** test version live in n8n (2026-12-12), id `2UfaHR5ocY2A7qtm`. It only handles messages that start with the test phrase `CLINIC-TEST`; everything else is dropped before anything is stored or answered (the connected account `mango.rope` also receives real DMs). Replies are fixed texts, no medical advice: P1 → "call 115", P2 → "team informed", other → "received". Test link: `https://ig.me/m/mango.rope`.

Approved answers (demo): `answers.json`, matched by `workflow/match.js` (tests `tests/match.test.mjs`). Used only when A3 says P3/P4 and the type is question, new appointment or other; hallux valgus answers need the word in the message; anything else gets the fixed "received" reply and stays in the inbox. After editing answers: `node a2-instagram/workflow/deploy.mjs`.

Files: `workflow/build.mjs` (builds the n8n JSON), `workflow/deploy.mjs` (publishes it, fills secrets inside n8n only), `workflow/register-webhook.mjs` (registers the Zernio webhook, event `message.received`, this account only), `workflow/hmac.js` (HMAC-SHA256 in plain JS for the Code node), `tests/hmac.test.mjs`, `tests/fake-webhooks.mjs` (13 signed fake webhooks against the live workflow, cleans up after itself). n8n keeps no data of successful runs. To go live for everyone: set `require_test_phrase` to false in `workflow/config.json` and redeploy, only after the real clinic account is used.


| | |
|---|---|
| Input | Zernio webhook `message.received` |
| Output | `conversations`, `messages`, `events`; reply through Zernio |
| Runs on | n8n workflow `mango · clinic · a2-instagram` |
| API | Zernio v2 `https://api.zernio.com/v2` (v1 `https://zernio.com/api/v1` works until 2027-03-07). Docs: `docs.zernio.com` |
| Auth | `Authorization: Bearer $ZERNIO_API_KEY` |

## Flow
1. Webhook arrives. Check `X-Zernio-Signature` = HMAC-SHA256 hex of the raw body with `ZERNIO_WEBHOOK_SECRET`. Wrong → 401, stop.
2. Answer 2xx at once (Zernio waits 5 seconds, retries up to 7 times).
3. Drop duplicates by the top-level `id` (store it as `messages.external_id`).
3b. **Staff take-over:** if `conversations.staff_owner` is set (a colleague pressed «برداشتن گفتگو» in the panel), the message is stored but the assistant does not answer. Only a danger sign still gets the 115 reply and an alert. «پس دادن به دستیار» clears it.
4. Find or create patient by Instagram username; write message + event.
5. Send to A3. P1/P2 → fixed safe reply + A6. Otherwise reply with A3's `suggested_reply` or A4 slot options.
6. Send: `POST /messages` (v2) with `conversationId`, or v1 `POST /inbox/conversations/{id}/messages` with `{accountId, message}`.

## How the workflow works now (2026-12-14)
`Parse` → `Lookup` (is this chat open? last assistant messages, patient) → `Gate` → `Save` → `Flow state` → (`A3` unless the message answers an open booking question) → `Plan reply` (approved answers, booking steps, safety replies) → `AI answer` (n8n AI Agent, only for general questions) → `Finish AI` (code check) → `Apply` (patient record, request, call-back) → `Send reply` → `Log reply`.
- Gate: `gate_mode` `session` (default) = `CLINIC-TEST` opens a chat for 24 hours; `open` = every DM is taken.
- The clinic name is added only to the first reply of a session.
- Booking questions: name → birth date → phone → confirmation. The open question is read from the last assistant message in the chat, so no extra state table. Logic: `workflow/flow.js`.
- Comment keywords: `workflow/comment-automations.mjs` creates paused Zernio automations; staff switch them on in Zernio.
- Tests: `node --test a2-instagram/tests/` (offline) and `node a2-instagram/tests/fake-webhooks.mjs` (live, fake data, cleans up).

## Simulator (2026-12-16)

`panel/app/demo/instagram/` sends signed fake Zernio webhooks (sender id `66…`, chat id `sim-<session>`) to this workflow and shows the stored reply, so a visitor tests the real assistant without an Instagram account. The server adds the test phrase to the first message of a chat. The workflow still tries to send the reply to Zernio, which fails harmlessly (no such chat); «Log reply» stores the text. Needs `ZERNIO_WEBHOOK_URL`, `ZERNIO_WEBHOOK_SECRET`, `ZERNIO_ACCOUNT_ID` in the panel environment. Rate limits are in `actions.js`.

## Limits to respect
- Meta's 24-hour window: auto replies only within 24 hours of the patient's last message. After that, staff only.
- Instagram account must be Business (check Zernio's connecting guide for Creator).
- Price (checked 2026-12-09): first 2 connected accounts free; incoming messages free; first 10,000 sent messages a month free.

## Setup (Mari)
`.env` needs `ZERNIO_API_KEY`, `ZERNIO_ACCOUNT_ID`; `deploy.mjs` creates `ZERNIO_WEBHOOK_SECRET` and `ZERNIO_WEBHOOK_URL`. Then `node a2-instagram/workflow/deploy.mjs` and `node a2-instagram/workflow/register-webhook.mjs`.
