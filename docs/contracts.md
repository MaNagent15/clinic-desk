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

## A1 phone tools (HTTP, served by `panel/` API)

All need header `x-tools-secret`. Each must answer in under 500 ms.

| Tool | Input | Output |
|---|---|---|
| `lookup_patient` | phone, or name + date of birth | patient id, name, upcoming appointments, active care plan |
| `find_slots` | appointment_type, priority, preferred_times | up to 3 options |
| `book_slot` | patient (id or new details), slot_id, reason | appointment id, status |
| `reschedule` | appointment id, new slot_id | new status |
| `create_callback` | phone, reason, priority | callback id |
| `log_call_outcome` | call id, outcome, summary | ok |

## Zernio webhook (A2 input)

Event `message.received`. Check `X-Zernio-Signature` (HMAC-SHA256 hex of the raw body with `ZERNIO_WEBHOOK_SECRET`) before anything else. Use the top-level `id` to drop duplicates. Answer 2xx within 5 seconds, then do the work.
