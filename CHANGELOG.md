# Changelog

## 2026-12-20 (SMS module, stage 1 of 3)
- **Text message after a confirmed booking, with a private link** `/appt/<token>`. The message (doctor, date, time from the database) goes only after a person confirmed the appointment (staff booking, staff «تأیید», staff move, or the P4 auto-confirm setting). An agent proposal sends nothing. One message per appointment (`sms_log.dedupe_key` is unique, so a double click or a second run adds none).
- **The patient's page:** opening the link only shows the appointment (date, time, doctor, status). «می‌آیم، تأیید می‌کنم» records that the patient will come (`appointments.patient_confirmed_at`; the status stays «تأییدشده» because that word means the clinic confirmed). «لغو نوبت» asks once more, then cancels and frees the time. Each is a button press (POST), never a plain visit, so link previews cannot change anything. A repeated click, a second device, or a confirm after a cancel changes nothing. The link works until the appointment starts; 20 presses per hour per link.
- **Status history:** table `appointment_history` (from, to, who: staff, agent, patient or system, note) for booking, confirmation, cancellation, move, done, no-show, expiry. New status «منقضی» (`expired`, frees the time). New staff buttons «انجام شد» and «نیامد» on the calendar, only after the visit time.
- **SMS log:** new page «پیامک‌ها» (all messages, status, error, number of tries, text; «سوابق این نوبت» shows the status history of one appointment). A failed send is logged with its error; «تلاش دوباره» retries (up to 5 tries in all, each try kept in `sms_attempts`). A failed send never breaks the booking. A patient without a phone number is logged as «ارسال نشد».
- **Replaceable gateway:** `panel/lib/sms.js` plus `panel/lib/sms-gateways/`. Only the demo gateway exists (sends nothing, shows the message in the log). `SMS_GATEWAY` and `PUBLIC_URL` in `.env.example`. A real Iranian provider is one more file; it needs a sender line and a check that sending from our server is allowed.
- Migration `007_sms_and_links.sql` (tables `appointment_history`, `appointment_links`, `sms_log`, `sms_attempts`; widens the status check; adds `patient_confirmed_at`; safe to run twice) run on Coolify `clinic_demo`; `schema.sql`, `refresh.sql`, `checks.sql` updated.
- Tests: 31/31 (11 new in `a4-scheduler/tests/sms.test.mjs`: text matches the database, one message per event, proposal sends none, error then retry, 5-try limit, no phone, confirm once, cancel once even with two clicks at once, expired link, history order, move). Checked in a browser on the local panel with a throw-away appointment (removed): open changes nothing, confirm, ask-before-cancel, cancel, reopen; pages «پیامک‌ها» and «تقویم» render. **Not deployed yet** (the code is local until pushed).
- Not in this stage: reminder before the visit (stage 2), waiting-list offer (stage 3), real SMS provider, automatic expiry of unconfirmed proposals (stage 2 job).

## 2026-12-20
- **Patient file (intake form + documents) with a private link.** Staff press «ساخت لینک ۷ روزه برای بیمار» on the patient page and send the link (DM or SMS). The patient, without logging in, fills five answers (main complaint, previous surgeries, medicines, allergies, conditions) and uploads photos or PDFs (JPG, PNG, PDF; 10 MB each, 15 per patient; the real type is checked from the first bytes, not the name). The patient can remove a file until staff review it. Staff see the answers and files on the patient page, open files (login required, every view logged), mark the form and each file «بررسی شد», and see «چه کسی چه کرد». A completion bar shows what is still missing. Nobody interprets the files automatically.
- Migration `006_patient_intake.sql` (tables `patient_intake`, `patient_documents`, `patient_upload_links`, `document_log`; files are stored in the database so they are backed up and survive redeploys), seed `05_patient_files.sql` (two fictional sample files), refresh script updated. Run on Coolify.
- The public demo shows a warning on the upload page (`DEMO_MODE` is on unless set to `0`): do not upload real information. Links are random 32-character tokens, noindex, expire after 7 days, can be revoked, and are rate limited.
- Checked in a browser: link made, form saved, a fake image rejected, a real image accepted, bad link refused, file route returns 401 without login and 200 with it, review recorded. Test rows removed. Note: `database/checks.sql` fails on appointment status after a few days because the demo data ages; the nightly refresh (not deployed) fixes that.

## 2026-12-19
- **Panel live on Coolify at `https://clinic.mangorope.ir`** (repo made public by Mari; Dockerfile, base `/panel`). Database connected through the internal host; the six variables were rebuilt through the Coolify API from `.env` (one had been saved empty, one cut short). 46 pages clean, simulator tested end to end on the public site. Old failed app deleted. Simulator buttons now wait until the chat session is ready. Instagram test pseudonyms show as «کاربر اینستاگرام N» on patient and request pages.
- Panel image has `curl` for Coolify's health check. `/api/health` no longer needs the database; `/api/health?db=1` checks it and names the error kind and target (never the user or password). `DATABASE_URL` tolerates paste mistakes.
- A2 and A3 redeployed from the repo after an accidental change in n8n; live A2 test 23/23.

## 2026-12-16 (steps 4 and 5)
- **Instagram chat simulator** at `/demo/instagram` (public like `/demo`; staff get a link to the same chat in the panel). A visitor chats as on Instagram; each message goes as a signed webhook through the **real A2 workflow** (triage, answers, booking steps, AI answer, 115 reply) and the reply is read from the database, so nothing is scripted. The side card shows what reception sees (patient, requests, priority). Limits: 300 characters, 40 messages per chat per hour, 80 per address, 600 in total. Checked end to end: address and hours, the four booking steps (patient record and request created), danger sign → 115 and a P1 request. The page tells visitors to use fictional data. New P1/P2 from the simulator send the normal staff alert (Telegram), like any real message.
- «دایرکت اینستاگرام» lists only Instagram chats; the tab «همه‌ی کانال‌ها» shows SMS, web and follow-up chats too.
- **Add the phone of an Instagram sender** on the request page («شماره‌ی بیمار را ثبت کنید»). If another record already has that phone, the two are merged (chats, requests, call-backs, appointments move; one record is deleted; logged). Instagram senders known by a pseudonym show as «کاربر اینستاگرام N» in the request title.
- «پاسخ پیشنهادی» says when the text is English (written for an English-speaking patient).
- Reports: Instagram messages, assistant and staff replies, calls, average time to close.
- Phone: the menu is behind a «منو» button, and the side guide is closed on small screens.
- Public `/demo` cost estimate no longer shows the profit margin or the invoice amount (only when logged in).
- Checked: 20/20 scheduler tests, 28 A2 offline tests, 42 panel pages with no English leftovers, mobile screenshots, merge and phone-add tested on throw-away rows (removed).

## 2026-12-16 (step 2)
- **Staff can take over an Instagram chat and answer from the panel** («دایرکت اینستاگرام»): «برداشتن گفتگو» → write → «فرستادن» (sent through the Zernio API) → «پس دادن به دستیار». Replies are refused after 24 hours (Instagram's window) with a plain message; a failed send says so and stores nothing. Sample chats (`demo-…`) store the message in the panel only and say so. A badge shows who holds a chat and «پیام تازه» when the patient wrote again.
- **A2 stays silent in a taken chat** (migration `005_staff_takeover.sql`, run on Coolify: `conversations.staff_owner`, `staff_taken_at`). The message is still stored; triage runs only if the local rules see a danger sign, and then the 115 reply is still sent. New node «Has reply?» skips sending when there is no text. Tests: 28 offline, 23 live fake-webhook checks (3 new: held chat silent, held chat still says 115, released chat answers again). One live AI answer fell back to the standard reply once (model hiccup) and passed on the rerun.

## 2026-12-16
- Demo data moved to today on Coolify `clinic_demo` (`database/demo/refresh.mjs`, approved by Mari): 8 open requests, 11 future appointments, 3 waiting for approval; old Instagram test chats and `ig_test_*` patients removed; `checks.sql` passes. A nightly n8n refresh is written (`database/demo/deploy-n8n.mjs`) but not deployed.
- Persian panel shows Persian names: staff («م. توکلی»، «دکتر ا. رحیمی»), procedures, follow-up stages, care status, missing information. English names stay for the phone tools and the scheduler. Migration `004_persian_labels.sql` (run on Coolify).
- Avatars are the first letter of the name on a soft colour (the old pictures did not match gender). Instagram senders known only by a pseudonym show as «کاربر اینستاگرام ۸۳۸۹۶۹».
- Instagram requests without a phone number say «در دایرکت اینستاگرام جواب بدهید» instead of «تماس بگیرید».
- Assistants page tells the truth: Instagram and triage «فعال», Telegram alert «نمونه‌ی نمایشی», follow-up messages «هنوز ساخته نشده»; no internal stage numbers.
- Checked: scheduler tests 20/20, 42 panel pages load with no English leftovers.

## 2026-12-14
- A2 Instagram rebuilt (all tests pass: 27 offline, 20 live fake-webhook checks):
  - **Chat session instead of a phrase on every message.** A chat opens with `CLINIC-TEST` and stays open for 24 hours while the person keeps writing (`gate_mode: "session"` in `a2-instagram/workflow/config.json`; `"open"` takes every DM). A hidden right-to-left mark in front of the phrase no longer blocks it.
  - **«کلینیک ارتوپدی سرو» only in the first reply** of a chat session.
  - **Booking requests step by step:** full name, birth date (Jalali or Gregorian), phone, then «اطلاعات شما ثبت شد…». Wrong answer is asked again once, then handed to staff. Answers are saved to the patient record, one request and one call-back are created for staff, the answers themselves make no extra requests. Danger signs in the middle still get the 115 reply. Logic and tests: `a2-instagram/workflow/flow.js`, `tests/flow.test.mjs`.
  - **General questions** (for example «زانو درد دارم») go to an n8n AI Agent node (Groq `openai/gpt-oss-20b`). The prompt forbids diagnosis, medicines, exercises and treatments; the answer is checked again in code (whole-word block list) and always gets the line «برای بررسی دقیق، لازم است دکتر شما را ویزیت کند…» plus the hint to write «نوبت». If the check fails, the normal "message received" reply is sent. Only for types question/other/new_appointment with priority P3/P4.
  - New approved answers: address and opening hours (made-up demo values, marked as samples in the reply). The old fixed booking answer was replaced by the steps above.
  - **Faster:** A3 now tries Groq first (OpenRouter had no credit and added 1–5 s): triage 2–3 s instead of 2–7 s. Answers to booking questions skip triage (about 1.2 s total).
- Zernio comment automations created **paused**: `clinic · comment · hallux`, `· booking`, `· address and hours` (`a2-instagram/workflow/comment-automations.mjs`). Public reply: «لطفاً دایرکت خودتون رو چک بفرمایید» plus a request to follow the page. DM text uses the approved answers and asks to continue in DM with `CLINIC-TEST نوبت`. Mari switches them on in Zernio.
- Panel: conversations show «اینستاگرام (Direct)».

## 2026-12-13
- A2 answers approved questions in DMs (demo content approved by Mari): hallux valgus (what, who, operation, recovery, what to bring, cost) and how to book. Danger signs still come first; no numbers invented. 11 matching tests and 15 live fake-webhook tests pass.
- Demo banner image (`demo-banner.png`, from Mari) wired into both demo pages.
- Persian panel shows patient names in Persian; Latin spelling kept in `first_name_en`/`last_name_en` for the English panel (`database/migrations/003_persian_names.sql`, run on Coolify). The phone tools accept either spelling.
- A3 live run after the fix: 40 cases, 0 P1/P2 missed (one network error rerun), no over-triage (`a3-triage/tests/results-2026-12-13.md`).
- A3 rule gap fixed and published: "pain" and "chest" near each other in either order («درد شدید در قفسه سینه»، «قفسه سینه‌ام درد می‌کند»), more breathing phrasings, near rules for bleeding, calf and wound, «‌ام» endings; negations kept. Offline: 20 new phrase tests pass, rules alone catch 17/20 P1/P2 cases (was 14/20), still 1 false hit.
- Foot surgeon Dr. A. Mehrvar and procedure "hallux valgus correction" added (seed, `database/migrations/002_foot_surgeon.sql` run on Coolify, 129 future slots). Draft answers waiting for approval in `docs/content/answers-draft.md` (not live).
- Panel: work-map guide beside every staff page; broken demo banner image replaced by a gradient (new image prompt: `demo-banner.png`); patient names in Latin script on demo pages. Two languages and the A7 wellness advisor added to the plan.
- Panel: grouped colour menu with counts; new pages for call-backs, approvals, patients (list and file), conversations, calls, post-op follow-up, 30-day report and staff-alert preview; inbox filters (urgent, mine); page headers with colour; "next step" line on the request page. Public scripted demo of the Telegram staff alert at `/demo/alerts` (no real Telegram, Mari: a demo link is enough for now).
- A2: every automatic reply now starts with «کلینیک ارتوپدی سرو»; the `CLINIC-TEST` gate stays. 13 fake-webhook tests pass after redeploy.
- A3 checked: OpenRouter answers "Payment required", Groq takes over automatically (dry run, 1.8 s).

## 2026-12-12
- A2 Instagram test version: n8n workflow `mango · clinic · a2-instagram` (check `X-Zernio-Signature`, drop everything without the test phrase, store event, call A3, fixed safe reply through Zernio, log reply). Zernio webhook registered for account `mango.rope`. 13 signed fake-webhook tests pass (bad signature 401, other account/outgoing/no phrase ignored, duplicate once, chest pain → P1 and "call 115"). Not yet tested with a real DM.
- Panel v2 stage 2 (part 1, look and demo): sidebar layout in a calm light style; inbox page rewritten as cards grouped "needs attention now" / the rest / call-backs, each with a plain "what to do" line; "agents" renamed "assistants" without A1–A6 codes; new public page `/demo` (no login, no database): scripted call simulator with 4 fictional scenarios (booking, danger sign P1 with no booking, dropped call becomes a call-back, caller asks for a human) next to a live "what reception sees" board, plus an editable monthly cost estimate for the business owner. Image prompts in `docs/design/image-prompts.md`; images go to `panel/public/images/`.
- Panel v2 stage 1 (safety): call-back "no answer" retries 3 times then marks the request unreachable; reschedule requests move the existing appointment (no second booking); slot offers only for booking-type requests; agent moves keep the old appointment until staff confirm (`replaces_id`); phone tools refuse P1 bookings, held urgent slots, someone else's appointment and name mismatches; `lookup_patient` shows appointments and care only after date of birth matches; P1 overdue after 5 min, P2 after 1 h until an outcome; live alert banner, sound toggle, tab title and 20 s refresh; cancel asks for a reason; taking a colleague's request asks first; agent switches work for A1/A4 and only admins change them; login limited to 5 wrong passwords per 15 minutes. Migration `database/migrations/001_safety.sql`. Scheduler tests 20/20.

## 2026-12-10
- Panel v2 plan saved in `docs/panel-v2-plan.md` (approved by Mari, not started): panel review findings, call path with no lost calls, live phone screen, smart Instagram, five stages. Phone line: Javantel for now. Instagram: Zernio.
- Step 3 done: A4 scheduler in `panel/lib/scheduler.js` with 14 tests on PGlite. Panel first version (Next.js 16, Persian RTL, Jalali dates): login, queue with call-backs, request page (flags, priority change with reason, A4 proposals, booking), day calendar, agents page; A1 phone tools API and health check; Dockerfile for Coolify.
- Step 2 done: A3 triage workflow in n8n, built and deployed from `a3-triage/workflow/` through the n8n API. Rules first (Persian normalisation, negation), then LLM with fallback OpenRouter → Groq → GapGPT, then flags from the database. 40 fictional test cases: 0 P1/P2 missed.
- `red-flags.json`: "confused"/«گیج» narrowed to sudden or severe confusion (was P1 for "confused about my appointment").
- Step 1 (in progress): final schema (`appointment_types`, `callbacks`, views `queue` and `free_slots`, more checks and indexes).
- Fictional seed: staff, 20 patients, slots for −10 to +14 days, appointments, care plans, nine demo stories (P1–P4, all channels).
- `database/checks.sql` and `database/reset.sql` (reset refuses any database other than `clinic_demo`).
- Step 1 done: loaded on Coolify `clinic_demo`, all checks pass.
- `docs/privacy.md`: secrets and database access checklist before real data.
- Target changed to a fictional clinic in Tehran: Tehran time, Saturday–Thursday (Thursday half day), Persian first, emergency 115. Updated CLAUDE.md, clinic profile, priority rules, prompts, agent READMEs, ACL care plan (Persian text), schema default language `fa`, seed (Iranian names, +98 phones, Persian stories), checks.
- Coolify `clinic_demo` reloaded with the Tehran seed; all checks pass.
- Checking what patients tell us: rules in `docs/priority-rules.md`; `requests.flags`, `original_priority`, `priority_changed_*`; view `patient_downgrades`; queue shows flags and past downgrades; triage contract and schema updated; seed story 10 (Ali); new checks. Panel is Persian first. Loaded on Coolify; all checks pass.

## 2026-12-09
- Folder structure for A1–A6, database, shared, panel, docs, portfolio-export.
- Base docs: architecture, contracts, priority rules, fictional clinic, privacy, test scenarios, build order.
- Draft database schema, JSON schemas, red-flag list, sample care plans.
