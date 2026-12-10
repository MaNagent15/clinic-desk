# A4 Scheduler

**Job:** choose slots by priority and waiting time. Plain code, no LLM, fully testable.

**Status:** not started (step 3). Code lives in `panel/` API; rules and tests live here.

## Rules
| Priority | Offer |
|---|---|
| P1 | No slot. 115 + A6 alert |
| P2 | Urgent slot today (held until 12:00). None left → staff callback within 1 hour |
| P3 | First 3 normal slots within 7 days; none → waitlist |
| P4 | First 3 normal slots, any date |

- Match slot length to the appointment type (`docs/clinic-profile.md`).
- Prefer the patient's surgeon for post-op checks.
- Status `proposed` until staff confirm, unless `agent_settings.a4.options.auto_confirm_p4` is true.
- Double booking is blocked by the unique index `one_booking_per_slot`.
- All times stored in UTC, shown in Tehran time. Friday closed, Thursday half day (`docs/clinic-profile.md`).
