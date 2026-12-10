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
