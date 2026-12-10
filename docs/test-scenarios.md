# Test scenarios

Each agent's `tests/` folder points back here. Mark each scenario pass/fail with the date in that agent's README.

## A1 Phone
1. Call at 02:00 asking for a new knee consult → books a proposed slot, confirms by text.
2. Caller hangs up mid-call → callback created, text sent.
3. Unanswered or dropped call → text back within 1 minute. Target: zero calls with no follow-up.
4. Caller says chest pain → "call 115", A6 alert, call logged P1.
5. Existing patient wants to move an appointment → reschedule works.
6. Latency: median reply delay under 1 second over 10 test calls.

## A2 Instagram (Zernio)
1. Persian DM asking for hours → answer in written Persian, no booking. English DM → answer in English.
2. Persian DM asking for a consult → answer in written Persian, slot proposed.
3. Same webhook sent twice → one reply only.
4. Bad signature → rejected, nothing stored.
5. DM after 24 hours from last patient message → no auto reply; staff queue only.

## A3 Triage
40 fictional messages in `a3-triage/tests/cases.jsonl` with expected type and priority. Target: every P1/P2 caught (no misses); type accuracy reported.

## A4 Scheduler
1. P2 before 12:00 → urgent slot offered.
2. P2 after urgent slots are gone → callback, not a far-away slot.
3. P3 → slot within 7 days or waitlist.
4. Two bookings for the same slot at once → only one succeeds.

## A5 Follow-up
1. Patient with ACL surgery yesterday → day-1 message sent.
2. Reply "fever 39" → A3 marks P2, A6 alert.
3. No reply in 24 hours → one reminder, then staff queue.

## A6 Notify
1. P1 → alert within 10 seconds.
2. Daily summary at 07:30 Tehran time.
