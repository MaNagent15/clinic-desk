# Clinic Desk panel v2: live phone, smart Instagram, no lost contact

## Resume here (saved 2026-12-10)

**Status (2026-12-12):** Mari said "continue". Stage 1 is built, tested and migrated on Coolify (see HANDOFF.md). Stage 2 starts only after Mari has looked at Stage 1 and says so.

Decided on 2026-12-12: look = unified inbox, calm light style; alerts = panel (banner, sound, title) plus Telegram; Stage 1 migration allowed on Coolify (done).

**Decided by Mari**
- The panel stays local for now; work goes stage by stage.
- Phone line: Javantel (`https://javantel.com/`) for now, final choice later.
- Smart DM: Zernio (`https://zernio.com/instagram`).
- Instagram covers more than booking: clinic information such as surgery duration, and keyword replies to DMs and comments that lead to places such as a Telegram channel.
- They want to see the inbound call path, the SIP line, where calls connect, that no call is lost, and live phone data in the panel.

**To decide (my recommendation first)**
- Voice assistant: Vapi with Azure Persian speech. Proposed, not confirmed.
- Switchboard between the line and the assistant (Asterisk). Proposed, not confirmed.
- Text-message alerts later, because Telegram is filtered in Iran.
- Voice assistant and switchboard still need Mari's final OK before Stage 4.
- Still open from before: clinic hours, automatic confirmation of P4 bookings, `agent-creator/` in `.gitignore`.

**Mari prepares**

| For | What |
|---|---|
| Stages 1 and 2 | Nothing |
| Stage 3 | Test Instagram Business account with the fictional clinic name; second Instagram account as the patient; Zernio account linked to the first; API key and account id in `.env`, never in chat; test Telegram channel; review of 15 fictional answers |
| Stage 4 | Vapi account, Azure Speech key, Javantel's answers, sanctions advice **before paying** |
| A3 (older) | OpenRouter credit, then re-run the 40 cases; check the GapGPT "Forbidden" error |

## Context

Mari reviewed the first plan and asked for three more things:
1. See how an inbound call works: the virtual line with a SIP trunk, where each call connects, and how no call is lost.
2. Manage the real-time phone assistant and watch its data live in the panel.
3. Instagram is more than booking: approved clinic information (for example how long a surgery takes), and keyword replies to a DM or comment that lead people elsewhere, such as a Telegram channel.

The panel review also found bugs that can lose or double-book a patient. Those come first. Everything stays local. After each stage: show Mari, update `HANDOFF.md` and `CHANGELOG.md`, commit, push, wait for their OK.

## How a call travels

```
Patient ─► Iranian number (SIP trunk) ─► Clinic switchboard (PBX) ─► Voice assistant ─► Panel tools API
                                            │ 1. logs every call the moment it rings
                                            │ 2. assistant silent for 10 s ─► reception phone
                                            └ 3. reception silent for 20 s ─► message + text + call-back
```

The switchboard sits between the line and the assistant, so a fault in the assistant or the panel cannot lose a call. Demo: no Iranian line. Browser call to the assistant first, then a softphone through the switchboard to show the SIP path.

**Where a call connects**

| Situation | Goes to |
|---|---|
| Danger sign (P1) | "Call 115 now", staff alert, no booking |
| Possible complication (P2) | Staff alert, then live transfer in clinic hours or call-back within 1 hour |
| Booking, move, cancel | Assistant, through the A4 tools |
| General question | Assistant, approved answers only |
| Caller asks for a person, or assistant fails twice | Reception; outside hours a call-back |
| Dropped or missed | Text within 1 minute and a call-back |

**No lost call, three layers**
1. The call row is written when it rings, not when it ends.
2. A call cannot end without an outcome. No outcome, dropped or missed creates a call-back automatically.
3. Every minute a check compares the switchboard log with `calls`. Anything missing becomes a call-back and shows in red.

**Line: Javantel for now (Mari, 2026-12-10), may change later.** Its pages offer SIP lines and cloud PBX, but no AI voice assistant, so it covers the number only. The provider settings live in one switchboard config file, so changing provider does not touch the panel or the assistant.
- Best fit for the demo: one Asiatech "SIP user" line (two calls at once, no channel fee, free incoming) plus our own switchboard. A full SIP trunk there starts at 10 channels.
- Not their cloud PBX: forwarding on no-answer needs the Diamond plan and the API needs Titanium (18.3 and 25.9 million toman a year, undated prices).
- Not stated on their pages, so ask first: registration from a foreign IP, username or static IP, codecs, documents, buyer living abroad.

**Voice assistant: Vapi recommended.** Its docs describe bring-your-own SIP trunk, live listening, and live control (`say`, `add-message`, `transfer`, `end-call`). I found no live monitoring in Retell's docs. The number is set with no fixed assistant: the panel answers `assistant-request` (limit 7.5 s), and if it fails Vapi uses `fallbackDestination` = reception. Persian: Azure has real-time `fa-IR` speech recognition and the Dilara and Farid voices, and Vapi lists Azure. Vapi's language page does not name Persian, so it must be tested first.

## Stage 1: Fix what can hurt a patient or a booking

| Problem (found in code) | Fix |
|---|---|
| "No answer" removes a call-back from the list (`doneCallback`) | Count attempts, set a new due time; after 3, request stays in the queue as "unreachable" |
| Reschedule request books a second appointment (`requests/[id]/page.js`) | "Move to this time" with the existing `reschedule()` |
| Cancel, complaint and question also get slot offers | Offer slots only for booking types; cancel requests get a cancel button |
| Agent reschedule cancels the confirmed appointment before staff approve | Keep the old one until staff confirm; new `appointments.replaces_id` |
| `book_slot`: known phone, different name → wrong patient | No booking; call-back for staff |
| `book_slot` skips priority and urgent hold; `reschedule` skips ownership | Check on the server |
| `lookup_patient` returns surgery details from the phone number alone | Only when date of birth matches too |
| P1 is never overdue; "taken" hides a P2 for good | P1 5 min, P2 1 hour, until an outcome is recorded |
| New P1 arrives silently | Auto refresh, sound, tab title, banner |
| "Take" silently replaces a colleague; cancel has no confirmation | Warn; confirm with a reason |
| Agent switches do nothing, but the page says they do | Tools API respects them; unbuilt agents show "not connected" |
| Any name can be picked; every role can change settings | Settings for `admin` only, limit login attempts; personal passwords before real data |

Files: `panel/lib/{scheduler,actions,auth}.js`, `panel/app/api/tools/[tool]/route.js`, `panel/app/page.js`, `panel/app/requests/[id]/page.js`, `database/schema.sql`, new `database/migrations/001_safety.sql`, `docs/contracts.md`. Migrations only add columns, tables and views. Ask Mari before running one on Coolify `clinic_demo`.

## Stage 2: New look, inbox, and the live phone screen with a simulator

This is where Mari sees the phone working, with no line and no paid account.

- **Look:** side menu, contact list, open contact (right to left). Calm light style, current green, channel icons, mobile view, all Persian labels and readable Jalali dates. Menu: Inbox, Live phone, Calendar, Patients, Agents.
- **Inbox:** phone, Instagram and follow-up together. Filters: channel, mine, overdue. Search by name or phone.
- **Live phone page:**
  - One card per active call: caller, duration, status (ringing, talking, transferring, ended), what the assistant is doing now ("looking for a time").
  - Transcript appears line by line. A danger word turns the card red at once.
  - Buttons: listen, whisper to the assistant, transfer to me, end. In the simulator they are marked as simulated.
  - Today's strip: calls, answered, booked, transferred, missed, **without follow-up (target 0)**.
- **Finished call:** duration, outcome, summary, chat-style transcript, what happened next, and "why this priority" (matched rule, highlighted sentence, claim against record). Uses existing `calls`, `rule_hits`, `flags`, `model_confidence`.
- **Danger check during the call:** plain code on each final line, reusing `checkRules` from `a3-triage/rules.js` and `red-flags.json`. Not dependent on the model.
- **Simulator:** plays fictional calls (booking, chest pain, dropped, asks for a person) through the same event endpoint a real platform will use. Only with `DEMO_MODE` on.
- Data: new `call_events` table; `calls.status`; `POST /api/phone/events`; live updates to the browser with server-sent events. Listen and control URLs stay on the server and are never sent to the browser.

## Stage 3: Smart Instagram (A2)

**Order for every DM.** The first match wins:
1. Danger sign → fixed 115 or "team informed" reply, staff alert. Always first, even if the message has a keyword.
2. A colleague has taken the conversation → the assistant stays silent.
3. Keyword rule → prepared reply and link.
4. Question → approved answer.
5. Booking → A4 times.
6. Anything else → staff.

- **Approved answers page:** question, answer (Persian, English), category (surgery duration, preparation, recovery, price, insurance, address, hours), approved by, review date. A1 and A2 answer only from approved rows. Medical topics need a surgeon's approval and end with "your doctor gives the exact answer at the visit". No approved answer → staff, and the question is listed as "people asked this".
- **Keyword rules page:** word or words, where (DM, comment, story reply; all posts or one), reply, up to 3 links (Telegram channel, booking, map, video), on/off, preview.
- **Comment flow:** comment with the word → one private DM → optional public "we sent you a DM". Public replies never contain health information.
- **Results per keyword:** comments → DMs → link clicks → patients → bookings. Shows which post brought patients, not only likes.
- **Reply from the panel**, with a timer for the 24-hour window.
- Limits to respect: one private reply per comment, within 7 days. On some accounts buttons are refused for non-followers and still use up that one reply, so comment DMs send the link as text.
- Zernio has its own comment automation. We do the matching ourselves, because the danger check must come first and Zernio does not document Persian matching (ی/ي, ک/ك, half-space). `normalizeText` in `rules.js` already handles this.
- Data: new tables `knowledge_items`, `keyword_rules`, `keyword_hits`. Files: `a2-instagram/workflow/`, `panel/app/{knowledge,keywords}/`.

**Service: Zernio (Mari, 2026-12-10).** First 2 accounts are free, with 10,000 sent messages and 2,000 automation runs a month. Business or Creator account; no Facebook Page needed with the default login (correct this in `a2-instagram/README.md` and the docs). Webhooks go to n8n, which is already public, so the panel can stay local.

Built and tested with fake webhooks first. Going live needs Mari: test Instagram Business account with the fictional clinic name, a second Instagram account to play the patient, Zernio account, `ZERNIO_API_KEY` and `ZERNIO_ACCOUNT_ID` in `.env`, a test Telegram channel, and a review of the 15 fictional answers I draft.

## Stage 4: Real phone (A1)

1. **Persian test first (about one hour):** 20 fictional sentences through Vapi with Azure `fa-IR`. Measure errors in names, numbers and dates, and reply delay. Below target → compare another speech provider before building more.
2. Browser call connected to the Stage 2 screen; simulator replaced by real events.
3. Switchboard (Asterisk) with a softphone: shows the SIP path, the fallback to reception, and the missed-call check.
4. Javantel line, after its sales team answers the open questions and after a sanctions check. Paying an Iranian company may itself be restricted for someone living mostly in the US, so the check comes before paying. If a foreign IP is refused, the switchboard moves to a small server in Iran. Measure voice quality from Iran to Vapi.

Needs Mari: Vapi account and Azure Speech key in `.env`, and a temporary tunnel while the panel is local.

## Stage 5: Follow-up and manager view

Follow-up board with pain by day, patient timeline across all channels, morning report of the night, filling cancelled times from the waitlist, staff priority changes exported as new A3 tests.

## What sets it apart (in order of value)

A Persian AI phone assistant alone is not new: Caren, Poshtyar and Gooya offer one, and Paziresh24 has online booking. Abroad, Assort Health and Zocdoc Zo triage or book by phone. My sources were mostly vendor pages, so they may have features I did not see.

1. No patient gets lost: every contact has an owner, a deadline and an outcome, with a "0 without follow-up" counter.
2. "Why this priority": the patient's own sentence highlighted, and the claim next to the record.
3. Front desk linked to recovery: today's call shown next to the day after surgery and the pain trend.
4. Cancelled times filled from the waitlist, staff decide.
5. Demo simulator for showing the product without a phone line.
6. Instagram results counted in patients and bookings, not likes.

## Questions for Javantel sales (ready to send)

Phone 02191301005, email info@javantel.com. Question 2 matters most: if the answer is no, the switchboard needs a small server in Iran.

> سلام. برای یک مرکز تلفن Asterisk به یک خط «سیپ یوزر» آسیاتک نیاز دارم. لطفاً راهنمایی کنید:
> ۱. اتصال با نام کاربری و رمز است یا IP ثابت؟
> ۲. آیا سرور خارج از ایران می‌تواند به خط وصل شود؟
> ۳. چند تماس ورودی هم‌زمان پشتیبانی می‌شود و آیا قابل افزایش است؟
> ۴. کدک‌های پشتیبانی‌شده کدام‌اند؟
> ۵. اگر سرور ما قطع باشد، تماس به شماره‌ی دیگری منتقل می‌شود؟
> ۶. چه مدارکی لازم است و آیا خریدار مقیم خارج از کشور می‌تواند خط بگیرد؟
> ۷. هزینه‌ی خرید، راه‌اندازی و ماهانه چقدر است و آیا خط آزمایشی دارید؟

## Sources (checked 2026-12-10)

- Vapi: docs.vapi.ai `/calls/call-listen`, `/calls/call-features`, `/server-url/events`, `/advanced/sip/sip-trunk`, `/advanced/sip/sip-networking`, `/api-reference/phone-numbers/create`, `/customization/multilingual`
- Azure Persian speech: learn.microsoft.com/azure/ai-services/speech-service/language-support
- Zernio: zernio.com/pricing, docs.zernio.com `/platforms/instagram`, `/webhooks/inbox`, `/comment-automations/create-comment-automation`, `/comments/send-private-reply-to-comment`
- Meta private replies: developers.facebook.com/docs/instagram-platform/private-replies/
- Javantel: javantel.com `/buy-sip-trunk/`, `/sip-trunk-asiatech/`, `/hosted-pbx/`

Not confirmed: Persian quality on Vapi, Telegram links in Zernio buttons, Persian keyword matching in Zernio, sanctions terms of Vapi.

## Not in this plan

Coolify deploy, real SMS sending, billing, electronic prescriptions, insurance.

## Verification

- `node --test ../a4-scheduler/tests/scheduler.test.mjs` from `panel/`, plus new tests for each Stage 1 rule.
- New tests: every simulated call ends with an outcome or a call-back; a call with no end event is caught within 2 minutes; chest pain turns the card red within 2 seconds of the line arriving and no booking is possible.
- Instagram tests with fake webhooks: wrong signature rejected, same message twice → one reply, keyword plus "fever after surgery" → danger reply and not the keyword reply, ي/ك spelling matches, unapproved medical question → staff.
- `database/checks.sql` after each migration, first on PGlite, then on Coolify.
- Every button clicked in a browser, desktop and mobile, with screenshots for Mari. Stories: Parisa, Kian (must end with one appointment), Leila, Ali.

## Added 2026-12-13 (planned, not built; proposal to be discussed)

### Two languages
The panel will have a Persian and an English version. All UI text moves into one dictionary per language, with right-to-left and left-to-right layouts and Jalali or Gregorian dates. Patient names are shown in Latin script.

### Online wellness advisor (A7)
Mari's request: an advisor for nutrition, health and exercise, personal to each patient, before and after surgery or for knee problems, with an agent linked to the patient file and a monthly progress report.
Limit that applies: agents give no medical advice. So A7 may only deliver plans that a clinician wrote or approved for that patient, collect what the patient reports, and pass anything else to staff. Danger signs go to the A3 rules first.
