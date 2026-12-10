# Priority rules (P1–P4)

Demo rules for a fictional orthopaedic clinic in Tehran. Not clinically checked. A clinician at the real clinic must review them before any real use.

The machine-readable list is `a3-triage/red-flags.json`. The rule check runs before the model, and the higher priority always wins.

| Priority | Meaning | What happens |
|---|---|---|
| P1 Emergency | Danger now | Reply "Please call 115 now." (Persian: «لطفاً همین الان با اورژانس ۱۱۵ تماس بگیرید.») Alert staff at once. No booking. |
| P2 Same day | Possible complication, often after surgery | Alert staff. Same-day urgent slot or staff call-back within 1 hour. |
| P3 This week | New problem or consult, not urgent | Proposed slot within 7 days. |
| P4 Routine | Information, reschedule, forms, billing | Answer, or next normal slot. |

## P1 examples
Chest pain; trouble breathing; coughing blood; heavy bleeding that does not stop; fainting or sudden confusion; sudden weakness or numbness on one side of the body; a limb that is cold, pale or blue with severe pain; bone through the skin; serious accident.

## P2 examples (mostly after surgery)
Fever of 38.5 °C or more; calf pain, swelling or redness; wound opening, pus or spreading redness; new numbness or tingling that does not go away; pain the prescribed medicine does not control; a fall on the operated limb; sudden hip pain with a shorter or turned leg after hip replacement; a cast that feels too tight.

## Queue order
Priority first, then waiting time (oldest first). A P2 that waits more than 1 hour without staff action is re-sent to A6.

## Wording
The agent names no condition and gives no diagnosis. It says what will happen next: "I'm letting the team know right now." (Persian: «همین الان به تیم درمان خبر می‌دهم.»)

115 is the ambulance (emergency medical) number in Iran.

## Checking what patients tell us

A patient may give wrong details, by mistake or to get an earlier slot. The rules:

1. **Red flags are always believed.** A false alarm costs one urgent slot; a missed emergency can cost a life. A3 never lowers a priority because a story looks doubtful.
2. **Faking gains nothing.** P1 gets no booking (only "call 115"). P2 gets a staff call first. Bookings stay proposed until staff confirm. Agents never tell patients which words lead to an earlier slot.
3. **A3 checks the story against the database and adds flags** for staff. Flags never change the priority.
4. **Staff decide.** After the call-back, staff may change the priority with a reason. The original priority, who changed it and why are kept.
5. **Agents ask for facts, not feelings:** "Did you measure your temperature? What was it?" instead of "How do you feel?"

### Flags (set by A3, shown in the panel)

| Flag | When |
|---|---|
| `new_patient` | No patient record matches the phone, Instagram account or name + date of birth |
| `identity_unverified` | The caller's phone does not match the patient record, or name and date of birth do not match |
| `no_surgery_on_record` | Message talks about a recent surgery, but `patient_care` has none for this patient |
| `contradicts_history` | Message conflicts with recent answers (for example: no fever yesterday, "fever for a week" today) |
| `repeat_downgrades` | Staff lowered this patient's priority 2 or more times in the last 90 days |

The panel shows how many times staff lowered a patient's priority before. This is information for staff only; it never lowers a priority by itself.
