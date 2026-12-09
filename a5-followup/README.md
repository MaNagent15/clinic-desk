# A5 Post-surgery follow-up

**Job:** after surgery, send timed check-ins (day 1, 3, 7, 14, 30), read the answers, keep each patient's stage and status up to date, and pass answers to A3 so red flags are caught.

**Status:** not started (step 6). Sample care plans drafted.

| | |
|---|---|
| Input | `patient_care` + `care_plan_steps` |
| Output | `checkins`; answers → `events` (channel `followup`) → A3 |
| Runs on | n8n schedule workflow `mango · clinic · a5-followup`, every hour |
| Sends by | SMS or the patient's channel (decide in step 6) |

## Patient status on the board
- `on_track`: answered, nothing worrying
- `needs_attention`: no answer after reminder, or a P3 issue
- `urgent`: P1/P2 from an answer
- `completed`: day 30 done

`care-plans/` content is demo content, not clinically checked.
