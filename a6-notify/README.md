# A6 Notify

**Job:** tell staff at once about P1, P2 and red flags; re-send if nobody acts within 1 hour; send a daily summary at 07:30 Tehran time. Alert text in Persian.

**Status:** not started (step 6). Text messages to patients (booking confirmation with a confirm/cancel link) are a separate module that already exists in the panel: `panel/lib/sms.js`, page «پیامک‌ها», see `docs/contracts.md`. Staff alerts here are not built yet.

| | |
|---|---|
| Input | new `requests` with P1/P2; daily schedule |
| Output | `notifications` rows; Telegram message to the staff chat |
| Runs on | n8n workflow `mango · clinic · a6-notify` (same pattern as MangoRope `util-notify`) |

Alert text: priority, channel, one-line summary, link to the request in the panel. No full medical text in Telegram.
