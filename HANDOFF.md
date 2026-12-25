# HANDOFF

Last update: 2026-12-25 (daily schedule steps 1-3 LIVE; intro video script approved, video not built yet)

## Deploy status (2026-12-19): live

- **Public site works:** `https://clinic.mangorope.ir` (panel login `/login`, demos `/demo`, `/demo/instagram`, `/demo/alerts`). `/api/health?db=1` → `{"ok":true,"database":"ok"}`. 46 pages scanned with no English leftovers; the simulator ran the full booking flow and the 115 case on the public site (replies 1.6–3.7 s). Test rows removed.
- Coolify app `xcyyi5trx7zowo4v55emgjel` (Public Repository `MaNagent15/clinic-desk`, `main`, Dockerfile, base `/panel`, port 3000). The old failed app was deleted through the API.
- **Claude now has Coolify API access:** `COOLIFY_URL` and `COOLIFY_API_TOKEN` in `.env` (names in `.env.example`). Use `/api/v1/applications/<uuid>/envs` (GET/POST/DELETE) and `POST /api/v1/deploy?uuid=<uuid>`; poll `/api/v1/deployments/<id>`. Do env changes and deploys yourself; do not send Mari to click.
- `DATABASE_URL` in Coolify uses the **internal** host of `clinic-demo-db` (`n4rsoxdcxfwdsdaokuhcwye0:5432`, network `coolify`); the public IP:5433 times out from inside the server. All six variables are literal (no interpolation), runtime only.
- To redeploy after a push: call the deploy endpoint (pushes do not deploy by themselves).
- Next: clinic profile pack for the next client (A.1b), then the live demo in the clinic section of the site (`D:\work\Portfolio`, outside this folder: needs Mari's OK), then the nightly refresh (needs her OK).
- Mari asked (2026-12-19) for the product to become a ready default for the next client: one app + one database per client (no multi-tenant); a clinic profile pack `clinics/<name>/` (name, address, hours, staff, procedures, answers, replies) applied by one script; demo «سرو» becomes the first pack.

## Daily schedule (Mari approved 2026-12-25)
- Step 1 built: page `/today` (table of the day, patient answer from the private link, reminder SMS status, close buttons, doctor view). Not deployed until Mari says so. No migration.
- Step 2 built: second text after 4 h and a call-back task 3 h before the visit for unanswered patients (migration 012 run on Coolify; settings on the Agents page; reminders still OFF). P1–P4 key added. Waiting-list migration is now 013.
- Step 3 built: visit report on «گزارش‌ها» (7/30/90 days, per doctor, per day) and CSV download. Daily schedule plan is complete; not deployed until she says so.
- (old note, done) (3) day summary and approval/no-show rates in reports, with download.
- n8n timer `mango · clinic · reminders` is ACTIVE (since 2026-12-25); the reminder switch on the Agents page decides if texts go. Mari received a test reminder.
- All three steps are LIVE (last deploy `a530b3b`, 2026-12-25). Also live: agents table as cards on phones, guide hidden for doctor roles, «بدون مسئول» filter and report card removed (Mari: negative tone).

## Intro video for clinic owners (Mari approved the script 2026-12-25)
- Script: `docs/video-script.md` (v2, 60 s, 11 shots, Persian subtitles, music without words; Mari adds her voice later). Rules read from MIT skill packs `charlie947/motion-graphics-skills` and `remotion-dev/skills` (not installed).
- Persian cut 1 BUILT (2026-12-25): `video/out/intro-fa-16x9.webm` (not in git; rebuild with `node video/render.mjs video`). Silent; Mari adds voice and music. Only the inbox is a real screenshot; other shots are drawn with fictional rows. The real surgeon name is still active in the live staff table (only hidden from the login list); the video swaps it on screen only.
- Next: Mari reviews the cut; then the video and a demo on `mangorope.ir` (find where that site lives first); then the English version; MP4 and 9:16 / 4:5 cuts need ffmpeg (her OK).
- Outside packages (Remotion, HyperFrames, ffmpeg) need Mari's separate OK. ffmpeg is not installed on the laptop.

## Panel review 2026-12-24 (Mari approved the plan; only part 1 built)
Plan file: `C:\Users\Windows 10\.claude\plans\melodic-baking-moore-of-c6de699f-8355-4f84-aab0-0f1699e7f50e.md` (outside the repo; the summary is here).
- **Round 6 (2026-12-25):** roles table (migration 011 run on Coolify; waiting list is now 012), add/remove roles, access table by sections, role picked with radio buttons when adding a person. Round 5 + 6 need push + deploy (GitHub still has `cb13206`). Two «دکتر عمید» rows exist (one wrongly مدیر): Mari fixes them with the new buttons.
- **Round 5 (2026-12-25):** access settings per role (`role_access`, migration 010 run on Coolify), enforced in `requireStaff()` through `panel/proxy.js`; remove/role-change/add staff; tidy login; tighter phone cards. Needs push + deploy. Waiting list migration is now 012. Things I told Mari are still open: personal logins (one shared password; the login list shows staff names to anyone who opens `/login`), the real doctor name «مهرور» in the public login list, link-preview text still says «داده‌ی خیالی» and an English meta description, calendar date uses a Latin comma, nightly refresh not deployed, n8n reminder timer waits for its credential.
- **Round 4 (2026-12-25):** small login list (3 names), page «همکاران و نقش‌ها» (`/staff`, admin adds names and roles), migration 009 run on Coolify, no tagline in the panel title, logo cache fix, background logo marks removed. Needs push + deploy. Note: migration number 009 is now used; the waiting list (stage 3) becomes 010.
- **Round 3 (2026-12-24):** menu text larger; new logo (cypress from spine segments) in `panel/public/images/logo.png` and `logo-mark.png`. Round 2 + stage 2 + round 3 are local commits, NOT pushed and NOT deployed yet; Mari pushes (`git push origin main`), then deploy. n8n timer `mango · clinic · reminders` is created but INACTIVE (id `2y36okTjWbg9E1fO`): after the deploy, Mari makes the credential `clinic · reminders secret` (Header Auth, header `x-tools-secret`, value = `PHONE_TOOLS_SECRET`) in n8n and attaches it to the node, then Claude activates it. The reminder switch on the Agents page stays off until she turns it on.
- **Round 2 (Mari's corrections, 2026-12-24):** one «تماس‌ها» page with call-backs inside; menu per role (`lib/roles.js`, view only); compact login. Local, not yet deployed. Next in the queue she named: SMS appointment text (stage 2: reminder before the visit).
- **Part 1 (look) done and deployed 2026-12-24** (commit `03a1d63`; public: health with database OK, new styles served). At deploy we found that no `/images/...` file had ever loaded on the public site (Dockerfile did not copy `public/`); fixed in the Dockerfile (`b7fe464`), deployed the same day: all `/images/...` return 200; public screenshots at 390/768/1280 show no page wider than the screen.
- **Part 2 (needs OK): "workspaces" in one app**: پذیرش، تماس هوشمند `/call` (with a full-screen «برج کنترل» for the reception screen)، دایرکت هوشمند `/dm`، بالینی، محتوا، مدیریت، «میز من». One login, one patient record; a patient drawer with one timeline (calls, DMs, SMS, appointments, surgery, follow-up) opens from any name. Roles decide which workspaces a person sees. Built together with personal logins and roles.
- **Part 3: view on the MedCore AI document**: one app and one database per clinic now, ready for many clinics later (Row-Level Security past ~10 clinics); keep Next.js; own personal login (Keycloak only for big customers); tasks and hand-overs in the database, n8n only for timing and connections; fixed core columns plus a JSON form per specialty; S3/MinIO when files grow; set-up wizard after two real clinics; Instagram post statistics only after an API check; AI on handwriting only with doctor approval and the original kept.
- **Risks to raise with the employer:** the seed has a doctor named «دکتر ا. مهرور» (`database/seed/01_setup.sql`, migration 002): a real doctor's name in a public demo needs written consent or a fictional name (decision open); the page has ~495k followers, so DM volume, Zernio and model costs and Instagram limits must be counted before connecting; Iranian rules on record keeping and server location need the clinic's lawyer; SMS with a link may be refused (Melipayamak error 14). Five questions for the employer are in the plan (staff numbers and who sees which patients, paper records, access to the real Instagram and phone line, who clinically approves the orthopaedic categories, server location).
- **Part 4 (ideas, each needs OK):** «صفر بدون پیگیری» (every item has an owner and a deadline; the count of untracked items is on every dashboard), one patient timeline, «از ریلز تا بیمار» (which post led to a DM, a booking and a visit), doctor's morning report, the control tower, "what the AI said vs what the person did" log, waiting-list auto-fill, a sales simulator, a second specialty pack, a configuration assistant.
- **Roadmap:** 0 = SMS stages 2 and 3; 1 = personal login, roles, workspaces; 2 = tasks and hand-overs, notifications, patient drawer, categories; 3 = call and DM workspaces, dashboards; 4 = full medical record and AI on documents; 5 = content workspace and real phone; 6 = clinic and specialty packs, then sales.
- Offered, not done: install and run the ui-ux-pro-max skill once for "RTL clinic admin dashboard" and save the result in `docs/design/` (needs Mari's OK to run outside code).
- Seen while testing, not fixed (small, outside part 1): the calendar day line uses a Latin comma («۱۴۰۵ دی ۴, جمعه»).

## SMS module (appointment text messages): 3 stages, Mari approved the plan 2026-12-20
Mari's checklist (a pasted spec) is judged feasible with changes: text goes after staff confirmation (not right after an agent proposal); patient confirm/cancel is a button press; n8n only triggers, the database stops duplicates; no multi-tenant now (one app and one database per client).
- **Stage 1 done and LIVE (tested 31/31, browser-checked, deployed 2026-12-20; public `/appt/<bad>` shows the invalid-link page, `/sms` and `/calendar` need login):** `panel/lib/sms.js`, `sms-gateways/demo.js`, `appt-links.js`, `app/appt/[token]/`, `app/sms/`, scheduler hooks, migration 007 (already run on Coolify, additive). See CHANGELOG 2026-12-20 (SMS module). Redeploy with `POST /api/v1/deploy?uuid=xcyyi5trx7zowo4v55emgjel`. Set `PUBLIC_URL` in Coolify only if the address changes (default `https://clinic.mangorope.ir`).
- **Stage 2 BUILT 2026-12-24 (Mari said go; local, not deployed):** `panel/lib/reminders.js`, `POST /api/reminders`, switch on the Agents page (off), tests 40/40. Missing: the n8n timer (every 10 minutes, `mango · clinic · reminders`, header `x-tools-secret`) and switching the setting on; do both only after Mari's OK. Original plan below:
- **Stage 2 plan (kept for reference):** reminder before the visit (interval from the Agents page, `agent_settings.a6.options`), an endpoint `/api/reminders` that n8n calls every 10 minutes, one reminder per appointment (`dedupe_key reminder:<id>`), none for cancelled; automatic `expired` for proposals nobody confirmed (function `expireAppointment` exists).
- **Stage 3:** waiting list (migration 012, tables `waitlist_entries`, `waitlist_offers`, offer deadline 30 min in hours / 2 h outside, next person on expiry, row lock so one time never goes to two people), page `/waitlist`, the request-page button becomes real.
- **SMS provider = Melipayamak (Mari's choice 2026-12-20). Gateway written and tested with a fake network, OFF** (`SMS_GATEWAY=demo`). To switch on: Mari gets an account and a sender line, sets `MELIPAYAMAK_USERNAME`, `MELIPAYAMAK_PASSWORD`, `MELIPAYAMAK_FROM` and `SMS_GATEWAY=melipayamak` in Coolify; Melipayamak must allow the Coolify server's IP (error 109); our text has a link and they may refuse links (error 14: ask them or use a pattern message); watch the first real send in «پیامک‌ها» because the reply format is unverified. Mari wants a demo version until the client approves: the demo gateway stays the default.
- **Open for Mari:** sending from our server and paying as a Canadian/US resident must be checked before any payment; the SMS text needs a clinician/clinic OK before real use.

## Added 2026-12-20 (Mari's wishes, in this order)
Done and deployed (public site checked: bad link page, file route 401 without login): patient file with private upload link (see CHANGELOG 2026-12-20). Not yet tried by Mari with her own eyes: ask her to open a patient page (for example فاطمه جعفری or سارا مرادی) and make a link.
Mari wants all of these built (she said all matter; reminder, post-surgery follow-up and waiting-list offers matter most). Status found in the code:
1. **Appointment reminder the day before, with confirm or cancel.** Not built (stage 2 of the SMS module above; the confirm/cancel link exists since stage 1). `notifications.kind` already allows `reminder`; `appointments` has no reminder column yet.
2. **Post-surgery follow-up (A5).** Tables, care plans and the follow-up board exist (`patient_care`, `care_plan_steps`, `checkins`, panel «پیگیری بعد از عمل»); the sender that messages patients and reads answers is NOT built (`a5-followup/README.md`: not started).
3. **Waiting list.** (Stage 3 of the SMS module.) Only a request status `waitlist` and a button exist. No automatic offer of a cancelled slot to the next person.
4. **Simple dashboard.** Partly: «گزارش‌ها» has counts (requests, Instagram messages, calls, time to close). Missing: bookings made, most asked questions, trend.
5. **Summary for staff when a chat is handed over.** Partly: A2 writes a request summary and the chat view shows all messages. Missing: a short summary at the top of the chat.
6. **Voice messages in Instagram DMs.** Not built.
Content for YouTube, Instagram and LinkedIn is separate from this codebase: a new session was suggested with the full brief (`docs/marketing/`).

**Order to build next (proposal, needs Mari's OK each):** 1) appointment reminder the day before with confirm/cancel (smallest, biggest effect on no-shows; needs a sender: SMS provider or Instagram for DM patients, decide), 2) waiting-list offer when a slot is cancelled (staff approve), 3) A5 post-surgery follow-up sender, 4) dashboard additions, 5) handover summary on top of a chat, 6) voice messages. Sending real SMS needs a provider and the allowlist rule in `docs/privacy.md`.
Mari also plans LinkedIn content besides YouTube and Instagram: handled in a separate session (suggested; brief in `docs/marketing/` when it runs). The 55-second reel scenario («47 unanswered messages → calm with the assistant») was written in chat only; the content session is asked to save it.
Mari used a voice call with Claude this session; the voice assistant sometimes answered from guesses, so trust files and git, not the call record.

## Priority queue: do these in order when Mari says «ادامه بده»

Done 2026-12-16 (see CHANGELOG): demo data refresh and Persian names, reply to DMs from the panel + A2 silent in a taken chat, Instagram simulator `/demo/instagram`, chats filter, add phone / merge patient, reports, phone menu, margin hidden in the public estimate.

**A. Put the demo on the site (most important: the goal is a real demo that others can try)**
1. ~~**Deploy the panel on Coolify**~~ done 2026-12-19, see Deploy status. (new app, build context `panel/`, `panel/Dockerfile`; health check `/api/health`). Fixes the slow pages (database is ~500 ms from the laptop, ~0 on Coolify) and makes `/demo` and `/demo/instagram` public. Needs Mari: the site address or subdomain, OK for a new Coolify app, and she enters the environment values herself in Coolify (never in chat): `DATABASE_URL` (internal URL), `PANEL_PASSWORD`, `PHONE_TOOLS_SECRET`, `ZERNIO_WEBHOOK_URL`, `ZERNIO_WEBHOOK_SECRET`, `ZERNIO_ACCOUNT_ID`, optional `ZERNIO_API_KEY` (only for replying to real DMs from the panel). Then: HTTPS check, cookie `secure` check, rerun the English-leftover scan and the simulator test against the public address, set `metadataBase`, link the site's «demo» button to `/demo` and `/demo/instagram`.
1b. **Clinic profile pack for the next client** (`clinics/<name>/` + one apply script; see Deploy status).
2. **Deploy the nightly demo refresh** (`database/demo/deploy-n8n.mjs`, 06:30 Tehran). Needs Mari's explicit OK: it wipes demo activity every morning. Do it right after 1, because public simulator chats pile up. Without OK, `node database/demo/refresh.mjs` does it by hand. Do not try to deploy it without her OK (an earlier attempt was blocked).
3. **Public-demo safety review:** simulator rate limits are in memory (one server only); decide if a daily cap and a bot check are needed; a danger sentence in the simulator sends a real Telegram alert (A6) and shows in the staff «فوری‌ها» count; staff pages stay behind the login.

**B. Mari's own tasks (small, unblock testing)**
4. Real send test from the panel: `CLINIC-TEST` from a second Instagram account → in the panel «برداشتن گفتگو» → answer. Not tried with a real DM yet.
5. Enable the three comment automations in Zernio on a test post (they are created and PAUSED: hallux `6b214c5661895148e87cc355`, booking `6b214c576dc8c2c67a080156`, address/hours `6b214c57480d9c4d487a4135`).
6. Decide `gate_mode` in `a2-instagram/workflow/config.json`: `session` (a chat must open with `CLINIC-TEST`, keeps real DMs on `mango.rope` safe) or `open`. Keep `session` until a separate clinic account exists.
7. Decide whether the A1 (phone) and A4 (scheduler) switches in the Agents page are turned on (off now).

**C. Product depth (each needs Mari's OK, in this order)**
8. Approved answers as a table + edit page (`knowledge_items`) and a keyword-rules page (plan Stage 3); today answers live in `a2-instagram/answers.json`.
9. Personal passwords and roles before any real data (one shared password now); login attempt limit exists.
10. Telegram alert for real: Mari creates a bot (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_STAFF_CHAT_ID` in `.env`); Telegram is filtered in Iran, so add SMS later.
11. Live phone screen + call simulator (plan Stage 2), then real phone (A1): 20-sentence Persian speech test on Vapi + Azure first, sanctions advice before paying any Iranian line (plan Stage 4, Javantel questions are in `docs/panel-v2-plan.md`).
12. A5 follow-up messages after surgery (not built; the page says so) and A6 as a real service; morning report; filling cancelled times from the waitlist.
13. Polish: click through every button on mobile; the panel only shows data in Persian but the database keeps English names for the tools.

**D. Before any real use (not Claude's call)**
14. A clinician reviews the AI answer prompt, the answers and the red-flag lists; real clinic text replaces the demo text.

Known facts: the AI answer (Groq `openai/gpt-oss-20b`) sometimes fails once and the standard reply is sent instead (safe, by design). A3 runs Groq first, then OpenRouter (needs credit), then GapGPT (returned Forbidden). Migrations 001–007 are all run on Coolify. Panel runs locally on port 3100 (`npm run build`, then `npx next start -p 3100`; restart after changes).

## Where we are

Step 0 done (structure and base docs).
Step 1 done (2026-12-10): schema + fictional seed + checks. See `database/README.md`.
GitHub: `MaNagent15/clinic-desk`. `.env` has `DATABASE_URL` (Coolify public TCP proxy, port 5433).

The demo now targets a fictional clinic in Tehran (Mari, 2026-12-10). Docs, prompts and seed are switched:
- Tehran time, Saturday–Thursday (Thursday half day), Friday closed.
- Hours are a placeholder: Saturday–Wednesday 09:00–17:00, Thursday 09:00–13:00.
- Persian first, English second. Emergency: 115. Staff alerts: Telegram.
- The Tehran seed is loaded on Coolify `clinic_demo`; all checks pass.

Added (2026-12-10): checking what patients tell us (`docs/priority-rules.md`). A3 adds `flags` (never changes priority); staff can lower a priority only with a reason; `patient_downgrades` view. Loaded on Coolify `clinic_demo`; all checks pass.

Step 2 done (2026-12-10): A3 triage live in n8n as `mango · clinic · a3-triage` (webhook `clinic-a3-triage`). 40 tests: 0 P1/P2 missed. See `a3-triage/README.md`.

Step 3 done (2026-12-10): A4 scheduler (`panel/lib/scheduler.js`, 14/14 tests) and panel first version (queue, request page, calendar, agents, A1 tools API). Runs locally on http://localhost:3100 against Coolify `clinic_demo`. `.env` now has `PANEL_PASSWORD` and `PHONE_TOOLS_SECRET` (generated).

**Panel v2 plan: read `docs/panel-v2-plan.md` first.** Stage 1 (safety fixes) done 2026-12-12: 20/20 scheduler tests; `database/migrations/001_safety.sql` run on Coolify `clinic_demo`; pages and alerts smoke-tested on the local panel. Next: Mari looks at Stage 1, then Stage 2 (new look, inbox, live phone screen with simulator).

**2026-12-16:** Panel review done (findings in this chat: stale data, no reply from panel, no takeover, slow pages because the panel is local and the database ~500 ms away, mobile, public demo). Step 1 done: demo data refreshed, Persian names, initials avatars, honest assistants page (see CHANGELOG). Next proposed: (2) reply to DMs from the panel + assistant goes quiet when staff take a chat, (3) deploy panel on Coolify + public demo page, (4) Instagram chat simulator in the demo, (5) mobile and reports. **Steps 4 and 5 done (2026-12-16):** Instagram simulator `/demo/instagram` (real A2 behind it), chats filter, add phone / merge patient, reports, phone menu, margin hidden in the public estimate. Still open: (3) deploy the panel on Coolify + public site (needs the site address and OK for a new Coolify app); nightly demo refresh deploy (needs OK). The simulator needs `ZERNIO_WEBHOOK_URL`, `ZERNIO_WEBHOOK_SECRET`, `ZERNIO_ACCOUNT_ID` in the panel's environment (root `.env` locally). **Step 2 done (2026-12-16):** reply from the panel + A2 silent in a taken chat (migration 005 on Coolify, A2 redeployed, panel rebuilt). Next proposed: (3) deploy the panel on Coolify + public /demo page, (4) Instagram chat simulator, (5) the rest (page also lists SMS/web/follow-up chats, link an unknown patient, mobile, reports). Waiting for Mari: OK to deploy the nightly demo refresh (`database/demo/deploy-n8n.mjs`).

**2026-12-14:** A2 rebuilt (chat session gate, name once, step-by-step booking request, AI Agent answer for general questions, address and hours, faster A3) and three paused Zernio comment automations. See CHANGELOG 2026-12-14. Open: Mari switches the comment automations on in Zernio (choose a test post first); decide `gate_mode` `session` or `open`; public `/demo` deploy needs the site address and OK for a new Coolify app; real clinic text replaces demo answers; clinician review of the AI answer prompt before any real use.

**2026-12-13 (evening):** approved hallux valgus and booking answers are live in A2 (demo only, `a2-instagram/answers.json`). Later: move them to a `knowledge_items` table with an edit page; a real clinic supplies its own text.

**2026-12-13 (later):** A3 rule gap (item 1) fixed and published. Dr. Mehrvar and hallux valgus added; answers in `docs/content/answers-draft.md` wait for approval, then build `knowledge_items` and the A2 matching step. Mari to generate `demo-banner.png`. Asked to propose later: two languages (fa/en) and the A7 wellness advisor (see `docs/panel-v2-plan.md`).

**2026-12-13:** Mari resumed for: menu and pages, colour, Telegram demo link (real bot not needed), clinic name in replies, provider fallback. All done. Items 2 and 4 below are answered. Item 1 (A3 rule gap) is still open and still recommended first; item 3 (hallux valgus) still waits for Mari.

Open items, in the order Mari should decide:
1. **A3 safety gap (recommended first):** `a3-triage/rules.js` misses «درد شدید قفسه سینه دارم», «درد شدید در قفسه سینه», «قفسه سینه‌ام درد می‌کند» (only the exact phrase «درد قفسه سینه» hits). A live test message was P1 only because of the LLM, rule_hits was empty. Fix = match "pain" and "chest" words near each other, keep negation, rerun the 40 cases, redeploy A3. Needs Mari's OK.
2. **Telegram alert (A6):** `TELEGRAM_BOT_TOKEN` and `TELEGRAM_STAFF_CHAT_ID` are empty in `.env`. Mari: create a bot with @BotFather, put the token in `.env`, add the bot to the staff chat and send a message; Claude then reads the chat id. Telegram is filtered in Iran, so keep the panel alert and add SMS later.
3. **Hallux valgus (هالوکس والگوس) and booking answers:** nothing about it exists in the repo. The fictional clinic has no foot surgeon and only 3 procedures (ACL, knee replacement, rotator cuff). Waiting for Mari: (a) add it to the fictional clinic with a fictional foot surgeon? (b) who approves the text (Mari as demo "surgeon")? (c) which questions to answer (what is it, duration, how to book, what to bring, price, insurance). Then build: approved-answers file and table (`knowledge_items`), an A2 step that matches question → approved answer, fallback to staff, danger check always first, tests. Medical wording is never invented by Claude; every answer needs an approver and a date and ends with "your doctor gives the exact answer at the visit".
4. Mari's question «کلینیک تست در پیام‌ها» was not clear: asked if she wants the clinic name in the replies, or a separate Instagram account for the fictional clinic. Unanswered.
5. A real second Instagram account is still missing for more tests; Mari's first test DM (chest pain) worked end to end: stored, P1, reply delivered through Zernio.
6. Public link for `/demo` (Coolify deploy or tunnel), and showing the demo to Javantel.
7. `.env` has duplicate `ZERNIO_*` lines (same values, harmless); Telegram values empty.
8. Older: reload the seed on Coolify (checks.sql fails on stale seed), A1/A4 switches are off, OpenRouter credit, GapGPT "Forbidden", clinic hours, P4 auto-confirm, `agent-creator/` in `.gitignore`, Javantel questions, sanctions advice.

A2 test (2026-12-12): workflow live, webhook registered; waiting for a real DM that starts with `CLINIC-TEST` sent from another Instagram account to `https://ig.me/m/mango.rope`. The account also receives real DMs; they are dropped unread. Not yet done: A6 Telegram alert for P1/P2, use A3's suggested reply, keyword rules, approved answers.

Stage 2 part 1 (2026-12-12): new look (sidebar, inbox cards) and public `/demo` call simulator built; Mari to review. Needs from Mari: generate the 8 images in `docs/design/image-prompts.md`; Zernio keys in `.env` (`ZERNIO_API_KEY`, `ZERNIO_WEBHOOK_SECRET`, `ZERNIO_ACCOUNT_ID` are empty now) for the Instagram test. Public link for `/demo` needs a deploy (Coolify) or a tunnel; not done. Not built yet from Stage 2: live phone page for staff, `call_events`, danger check during a call.

Stage 1 notes: agent switches now matter. A1 and A4 are off in the database, so the phone tools API answers 403 `agent_off` until an admin switches them on in the panel. `checks.sql` on Coolify fails "3 appointments with a status that does not match their time" because the seed is two days old (past appointments still confirmed); a reload of the seed fixes it (asks Mari first).

Original plan summary: Five stages: (1) fix bugs that can lose or double-book a patient, (2) new look, unified inbox, live phone screen with a simulator, (3) smart Instagram with approved answers and keyword replies, (4) real phone, (5) follow-up and manager view. Decided by Mari: panel stays local for now; phone line from Javantel for now; Instagram through Zernio.

Coolify deploy of the panel is on hold (Mari wants it local for now).

## Open decisions (Mari)

- Panel v2: see "To decide" in `docs/panel-v2-plan.md` (voice assistant and switchboard before Stage 4; text-message alerts later). Decided 2026-12-12: unified inbox in a calm light style; panel alerts plus Telegram.
- Seed on Coolify is two days old: reload it so `checks.sql` passes again (resets demo data; ask first).
- Panel on Coolify: on hold; later create the app and pick a domain (`panel/README.md`, "Deploy on Coolify").

- OpenRouter has no credit ("Payment required"): add credit, then re-run `a3-triage/tests/run-workflow.mjs`. Until then A3 runs on Groq.
- GapGPT answered "Forbidden" after a few calls: check credit or rate limit in the GapGPT panel.

- Clinic hours (placeholder now).
- Phone: line from Javantel for now (Mari, 2026-12-10). Questions for their sales team are in `docs/panel-v2-plan.md`. Voice assistant: Vapi recommended, not confirmed. Sanctions advice before paying anything.
- Bookings: always staff-approved, or auto-confirm for P4?
- `agent-creator/` is untracked: add it to `.gitignore`?

## Must do before agents send anything

- Seed phones (+98 999 999 01xx) are not reserved for fiction. A1, A5 and A6 send only to an allowlist of test numbers in demo mode (add the setting in step 5/6).

## Notes

- Red-flag list and care plans are demo content, not clinically checked. A clinician at the real clinic must review them before any real use.
- Sanctions: Mari is Canadian and mostly in the US; the clinic is in Iran. Legal check before any real use or contract (`docs/privacy.md`).
- Telegram is filtered in Iran; staff need a working connection for alerts.

- Zernio comment automations: still PAUSED. Mari said «روشن کن» on 2026-12-20; they have no post filter, so they would answer every comment on every post of the real `mango.rope` account. Zernio allows one active automation per post (`platformPostId`, from GET /v1/external-posts). Waiting for Mari to pick one test post.
