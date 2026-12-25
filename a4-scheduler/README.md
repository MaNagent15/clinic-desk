# A4 Scheduler

**Job:** choose slots by priority and waiting time. Plain code, no LLM, fully testable.

**Status:** done (step 3, 2026-12-10). Code: `panel/lib/scheduler.js`. Tests: `tests/scheduler.test.mjs` (run `cd panel && npm test`).

## Appointment history and text messages (2026-12-20)
Every status change goes through `logStatus` into `appointment_history`. After a booking or confirmation that a person decided, `notifyBooked` (in `panel/lib/sms.js`) sends one text with the private link `/appt/<token>`; a failure there never breaks the booking. New in `scheduler.js`: `closeAppointment` (done or no-show, only after the visit time), `expireAppointment` (proposed → expired), `cancelAppointment` has `actor` (`staff` or `patient`). Tests: `tests/sms.test.mjs`. Stage 2 (`panel/lib/reminders.js`, `POST /api/reminders`): reminder before the visit and expiry of old proposals; second text and call-back task for visits the patient did not confirm; tests: `tests/reminders.test.mjs`.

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
- Reschedule: staff move = new booking confirmed and old one cancelled together. Agent move = new booking `proposed`, old one stays until staff confirm (`appointments.replaces_id`); confirming cancels the old one in the same transaction. If the new slot is taken, nothing changes. An agent can only move its own patient's appointment, and only one move can wait per appointment.
- Agent bookings are checked on the server: no booking for P1; urgent slots held for P2 are refused for any other priority.
- Only booking-type requests (new appointment, reschedule, post-op, urgent, or any P2) get slot offers. A reschedule request offers times for the patient's next appointment instead of a second booking.
- Call-back "no answer": retry later (P1 15 min, P2 30 min, P3 4 h, P4 24 h); after 3 tries the call-back closes and the request is marked unreachable (`requests.unreachable_at`) and stays in the queue.
- Overdue (queue): P1 after 5 minutes, P2 after 1 hour, until there is an outcome (proposed or confirmed appointment, or a done call-back). Taking a request is not an outcome.
- Call-back due: P1 now, P2 1 hour, P3 24 hours, P4 48 hours.
- Status `proposed` until staff confirm, unless `agent_settings.a4.options.auto_confirm_p4` is true.
- Double booking is blocked by the unique index `one_booking_per_slot`.
- All times stored in UTC, shown in Tehran time. Friday closed, Thursday half day (`docs/clinic-profile.md`).

## Test results
- 2026-12-12: 20/20 pass (6 new: agent move waits for staff, staff move, ownership, P1 and held urgent slots, three no-answer tries, overdue rules, slot offers by type).
- 2026-12-10: 14/14 pass (`tests/scheduler.test.mjs`, PGlite with the real schema and seed, clock fixed to Saturday). Covers A4 scenarios 1–4 from `docs/test-scenarios.md`, plus: P1 no slot, urgent slots not given to P3 before release, slot length and provider role, own surgeon first, staff vs agent booking, auto-confirm P4, reschedule, call-back due time.
