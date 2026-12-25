# Panel (admin + API)

Next.js 16 app (plain JavaScript), Persian (RTL) first, Jalali dates in Tehran time. Fictional data only.

**Status:** first version (step 3, 2026-12-10). Runs locally against Coolify `clinic_demo`; Coolify deploy: see below.

## Pages
- `/` Queue: open requests sorted by priority, then waiting time. P2 waiting over 1 hour is marked. Shows A3 flags and how often staff lowered this patient's priority before. Open call-backs with "called" / "no answer".
- `/requests/<id>`: summary, red flags, flags, patient message and conversation, suggested reply; take, set status, call-back; change priority only with a reason (kept in `original_priority`, `priority_changed_*`); A4 slot proposals with "book and confirm"; confirm or cancel the patient's appointments.
- `/staff` («همکاران و نقش‌ها», admin changes): staff list with role, login-list switch, remove, add; table of which pages each role may open (`role_access`). `/no-access` is shown when a role may not open a page. `proxy.js` passes the address to `requireStaff()`, which does the check.
- `/reports?r=7|30|90`: visit report (attendance, no-show, cancel, patient confirmed, per doctor and per day) plus the older charts; `/reports/export?r=` downloads a CSV (`lib/visit-report.js`).
- Guide: «راهنمای پنل» sits in the side menu (folded), two parts: where you are in the daily work, and what P1–P4 mean (`app/Guide.js`, `PriorityKey` in `app/ui.js`).
- `/today?day=YYYY-MM-DD`: the day as one table (time, patient, doctor, type, reminder SMS, patient answer, status), counters, warning for visits not yet marked, آمد/نیامد buttons for admin and front desk. A doctor sees only their own rows without buttons or phone numbers.
- `/calls`: tab «باید بگیرید» (open call-backs) and tab «تاریخچه‌ی تماس‌ها»; `/callbacks` redirects here. The menu follows the role's access (`lib/roles.js` lists pages and defaults; `lib/access.js` reads the database).
- `/calendar?day=YYYY-MM-DD`: one day per provider, free / proposed / confirmed slots, urgent slots marked; confirm or cancel. Friday skipped.
- `/agents`: agents on/off (`agent_settings`) and A4 auto-confirm for P4. Only `admin` can change them. The A1 and A4 switches work (the tools API refuses their tools when off); the others show "not connected" until their agent is built.
- **Layout (2026-12-24):** side menu in groups that fold («کارهای امروز» always open; the group of the current page opens by itself; a folded group shows the sum of its badges; state kept per browser in `localStorage`, nothing in the database). On a computer «جمع کردن منو» folds it to a strip of icons. On a phone (≤ 820 px): short top bar (logo, name, bell with the urgent count), bottom bar with صندوق, دایرکت, تقویم, تماس برگشتی and «بیشتر», which opens the menu as a drawer (Escape or a tap outside closes it). The work map becomes «راهنمای این صفحه» in the drawer. «فوری» and «مال من» are tabs on the inbox (old addresses `/?f=urgent`, `/?f=mine` still work; new `/?f=nobody`).
- Every page: alert banner and optional beep for a new P1/P2 (sound switch in the menu), count in the tab title, queue refreshes every 20 seconds (`app/Live.js`, `GET /api/alerts`). Cancelling an appointment asks for a reason. Taking a request that a colleague has asks first. Login: 5 wrong passwords per 15 minutes per address.
- `/login`: one shared password (`PANEL_PASSWORD`) and the staff member picks their name. Every action is logged in `staff_actions` under that name.

## API
- `POST /api/tools/<tool>` for A1 (header `x-tools-secret` = `PHONE_TOOLS_SECRET`): `lookup_patient`, `find_slots`, `book_slot`, `reschedule`, `create_callback`, `log_call_outcome`. Shapes in `docs/contracts.md`. Agent bookings stay `proposed`.
- `GET /api/health`: database check, for monitoring.

## Code
| File | What |
|---|---|
| `lib/scheduler.js` | A4 rules (`a4-scheduler/README.md`); used by pages and tools |
| `lib/db.js` | Postgres pool; `query` and `tx` |
| `lib/auth.js` | Session cookie (HMAC-signed staff id) |
| `lib/actions.js` | Server actions for all forms |
| `lib/format.js` | Jalali dates, Persian labels |
| `lib/brand.js` | Clinic name, tagline and logo in one place (the next client changes only this) |
| `app/Nav.js` | Menu groups, phone top and bottom bars, drawer |
| `app/Icon.js` | Line icons (drawn after Lucide, ISC licence); `PageHead icon="<name>"` uses them |

## Run locally
```
cd panel
npm install
npm run build && npm start        # http://localhost:3100 — reads ../.env
npm test                          # A4 tests (PGlite)
```

## Deploy on Coolify
1. Coolify → project `clinic-desk` → **+ New → Application → GitHub** (private repo `MaNagent15/clinic-desk`), branch `main`.
2. Build pack **Dockerfile**, base directory `/panel`, port `3000`.
3. Environment: `DATABASE_URL` (internal URL: container name, port 5432), `PANEL_PASSWORD`, `PHONE_TOOLS_SECRET`.
4. Domain, for example `https://clinic-demo.mangorope.ir`; health check path `/api/health`.

## Not yet
Patient records cannot be created or edited in the panel yet (agents and A1 `book_slot` create them). Conversations page per patient and the follow-up board come in step 6.
