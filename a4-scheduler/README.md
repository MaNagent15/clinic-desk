# A4 Scheduler

**Job:** choose slots by priority and waiting time. Plain code, no LLM, fully testable.

**Status:** done (step 3, 2026-12-10). Code: `panel/lib/scheduler.js`. Tests: `tests/scheduler.test.mjs` (run `cd panel && npm test`).

## Rules
| Priority | Offer |
|---|---|
| P1 | No slot. 115 + A6 alert |
| P2 | Urgent slot today (held for P2 until 12:00, Thursday 11:00); if none, any free slot later today. None left → staff call-back within 1 hour. Never a slot on another day |
| P3 | First 3 slots within 7 days, at least 2 hours ahead (urgent slots only after release); none → waitlist |
| P4 | First 3 slots, any date, same rules as P3; none → waitlist |

- Match slot length to the appointment type (`docs/clinic-profile.md`).
- Prefer the patient's surgeon for post-op checks and urgent reviews.
- Staff bookings from the panel are confirmed at once (a human decided). Agent bookings stay `proposed`.
- Reschedule = new booking + cancel old, in one transaction: if the new slot is taken, nothing changes.
- Call-back due: P1 now, P2 1 hour, P3 24 hours, P4 48 hours.
- Status `proposed` until staff confirm, unless `agent_settings.a4.options.auto_confirm_p4` is true.
- Double booking is blocked by the unique index `one_booking_per_slot`.
- All times stored in UTC, shown in Tehran time. Friday closed, Thursday half day (`docs/clinic-profile.md`).

## Test results
- 2026-12-10: 14/14 pass (`tests/scheduler.test.mjs`, PGlite with the real schema and seed, clock fixed to Saturday). Covers A4 scenarios 1–4 from `docs/test-scenarios.md`, plus: P1 no slot, urgent slots not given to P3 before release, slot length and provider role, own surgeon first, staff vs agent booking, auto-confirm P4, reschedule, call-back due time.
