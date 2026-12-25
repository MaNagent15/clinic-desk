# Contracts

The shapes all agents share. JSON Schema files are in `shared/schemas/`. Change a shape here first, then the schema, then the code.

## Event (any channel → `events`)

```json
{
  "id": "uuid",
  "channel": "phone | instagram | web | sms | followup",
  "direction": "incoming | outgoing",
  "patient_id": "uuid or null",
  "conversation_id": "uuid",
  "text": "what the person said or wrote (transcript for calls)",
  "language": "en | fa",
  "received_at": "ISO 8601",
  "source_ref": "provider id (Zernio message id, call id)"
}
```

## Triage result (A3 → `requests`)

```json
{
  "event_id": "uuid",
  "type": "new_appointment | reschedule | cancel | question | post_op | complaint | urgent | other",
  "priority": "P1 | P2 | P3 | P4",
  "red_flags": ["fever_after_surgery"],
  "summary": "one short line for staff",
  "missing": ["date_of_birth", "phone"],
  "suggested_reply": "text, or null when staff must answer",
  "rule_hits": ["ids from red-flags.json that matched"],
  "flags": ["new_patient | identity_unverified | no_surgery_on_record | contradicts_history | repeat_downgrades"],
  "model_confidence": 0.0
}
```

The rule check runs first. If a rule matches, its priority wins even if the model says lower.
`flags` are notes for staff about details that do not match the database; they never change the priority (`docs/priority-rules.md`).

## Booking (A4)

Input: `request_id`, `appointment_type`, `priority`, optional `preferred_times`.
Output:

```json
{
  "options": [{ "slot_id": "uuid", "start": "ISO 8601", "provider": "name" }],
  "status": "proposed | confirmed | waitlist | callback",
  "reason": "why these slots"
}
```

## Appointment text message and private link (panel, since 2026-12-20)

- Tables: `sms_log` (one row per message, `dedupe_key` unique, status queued/sending/sent/failed/skipped), `sms_attempts` (one row per try), `appointment_links` (one token per appointment, expires when it starts), `appointment_history` (every status change: from, to, actor staff/agent/patient/system).
- Appointment statuses: `proposed`, `confirmed` (the clinic confirmed), `cancelled`, `done`, `no_show`, `expired`. `appointments.patient_confirmed_at` = the patient pressed confirm on the link.
- Code: `panel/lib/sms.js` (`sendBookingSms`, `retrySms`, `gatewayFor`), gateway shape `{ name, send({ to, text }) → { ok, ref } | { ok: false, error } }` in `panel/lib/sms-gateways/`, patient actions in `panel/lib/appt-links.js` (`linkView`, `patientConfirm`, `patientCancel`).
- Reminder (stage 2): `POST /api/reminders` with header `x-tools-secret` (= `PHONE_TOOLS_SECRET`), called by a timer every ~10 minutes. Sends one reminder (`kind reminder`, `dedupe_key reminder:<appointment id>`) for each confirmed appointment that starts in more than 2 hours and within `reminder_hours` (12, 24 or 48; default 24), only 08:00–20:00 Tehran time, and expires proposals whose time has passed. Switch and hours: `agent_settings` a4 `options.reminders` (default off) and `options.reminder_hours`, set on the Agents page (admin). Unanswered visits (patient has not pressed confirm): a second text (`dedupe_key reminder2:<id>`) `reminder_second_h` hours (2, 4 or 6; default 4) after the first one, and one call-back task per appointment (`callbacks.appointment_id`, migration 012) when the visit is within `reminder_call_h` hours (2, 3 or 4; default 3); the task takes the priority of the original request (P3 if none) and is closed when the patient answers or the visit passes. Work order: request urgency, then request age. Reply: `{ ok, expired, reminders: 'on'|'off'|'quiet_hours', due, sent, second, failed, callbacks, closed }`.
- Public page: `/appt/<token>` (noindex). A page visit changes nothing; confirm and cancel are server actions behind buttons.
- Rule: a message is sent only for a confirmed, future appointment; the text holds doctor, date, time and the link, never medical details.

## A1 phone tools (HTTP, served by `panel/` API)

All need header `x-tools-secret`. Each must answer in under 500 ms. A tool of a switched-off agent (`agent_settings`: `lookup_patient` and `create_callback` need A1, `find_slots`, `book_slot` and `reschedule` need A4) answers 403 `agent_off`: the assistant hands the caller to staff. `log_call_outcome` always works.

| Tool | Input | Output |
|---|---|---|
| `lookup_patient` | phone (+ date of birth), or name + date of birth | patient id, name, `verified`. Appointments and care plan only when `verified` is true (date of birth matches); otherwise ask for it and call again |
| `find_slots` | appointment_type, priority, preferred_times | up to 3 options |
| `book_slot` | patient (id or new details), slot_id, priority | appointment id, status. Errors: `slot_taken`, `p1_no_booking`, `urgent_slot_held` (held urgent slots only for P2), `name_mismatch` (the phone is on a record with another name or date of birth: nothing is booked, a call-back is created) |
| `reschedule` | appointment id, new slot_id, patient_id (must own the appointment) | new status `proposed`; the old appointment stays until staff confirm (`old_kept_until_confirmed`). Errors: `not_your_appointment`, `move_pending` |
| `create_callback` | phone, reason, priority | callback id |
| `log_call_outcome` | call id, outcome, summary | ok |

## Zernio webhook (A2 input)

Event `message.received`. Check `X-Zernio-Signature` (HMAC-SHA256 hex of the raw body with `ZERNIO_WEBHOOK_SECRET`) before anything else. Use the top-level `id` to drop duplicates. Answer 2xx within 5 seconds, then do the work.
