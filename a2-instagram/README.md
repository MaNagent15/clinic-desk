# A2 Instagram DM (Zernio)

**Job:** read Instagram DMs, answer simple questions, collect details and propose a slot. Anything unclear goes to staff.

**Status:** not started (step 4).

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
4. Find or create patient by Instagram username; write message + event.
5. Send to A3. P1/P2 → fixed safe reply + A6. Otherwise reply with A3's `suggested_reply` or A4 slot options.
6. Send: `POST /messages` (v2) with `conversationId`, or v1 `POST /inbox/conversations/{id}/messages` with `{accountId, message}`.

## Limits to respect
- Meta's 24-hour window: auto replies only within 24 hours of the patient's last message. After that, staff only.
- Instagram account must be Business (check Zernio's connecting guide for Creator).
- Price (checked 2026-12-09): first 2 connected accounts free; incoming messages free; first 10,000 sent messages a month free.

## Setup (Mari)
Zernio account → connect test Instagram Business account → API key and webhook secret in `.env` → webhook URL = the n8n workflow's production URL, event `message.received`.
