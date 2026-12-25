// Stage 2 of the SMS module: the reminder before the visit, and housekeeping for proposals nobody confirmed.
// Unanswered visits (the patient did not press confirm on the private link):
//   - a second text, reminder_second_h hours after the first one (once; dedupe key reminder2:<id>);
//   - a call-back task for staff when the visit is within reminder_call_h hours (one per appointment).
// Order of work: urgency of the original request first, then how old the request is.
// An outside timer (n8n, every ~10 minutes) calls POST /api/reminders. Running it twice sends nothing twice
// (sms_log.dedupe_key and callbacks.appointment_id are unique). Settings live in agent_settings a4.options:
// reminders (default off), reminder_hours (24), reminder_second_h (4), reminder_call_h (3).
import { sendReminderSms, gatewayFor } from './sms.js';
import { expireAppointment } from './scheduler.js';
import { time } from './format.js';

const QUIET_FROM = 8, QUIET_TO = 20;        // Tehran hours in which a text may go out
const MIN_LEAD_H = 2;                        // a visit that starts sooner than this gets no reminder
const BATCH = 200;

export async function reminderSettings(db) {
  const { rows } = await db.query(`SELECT options FROM agent_settings WHERE agent = 'a4'`);
  const o = rows[0]?.options || {};
  const pick = (v, list, dflt) => (list.includes(Number(v)) ? Number(v) : dflt);
  return {
    enabled: o.reminders === true,
    hours: pick(o.reminder_hours, [12, 24, 48], 24),
    secondAfter: pick(o.reminder_second_h, [2, 4, 6], 4),
    callBefore: pick(o.reminder_call_h, [2, 3, 4], 3),
  };
}

// Most urgent request first, then the oldest request; visits without a request go last, by visit time.
const URGENCY_ORDER = `CASE r.priority WHEN 'P1' THEN 1 WHEN 'P2' THEN 2 WHEN 'P3' THEN 3 WHEN 'P4' THEN 4 ELSE 5 END, r.created_at NULLS LAST, sl.starts_at`;

// Proposals whose visit time has passed: expired, the time is free again. Always runs (housekeeping).
export async function expireStaleProposals(db) {
  const { rows } = await db.query(
    `SELECT a.id FROM appointments a JOIN slots sl ON sl.id = a.slot_id WHERE a.status = 'proposed' AND sl.starts_at <= now() LIMIT $1`, [BATCH]);
  let n = 0;
  for (const r of rows) if ((await expireAppointment(db, { appointmentId: r.id, note: 'زمان نوبت گذشت و کسی تأیید نکرد' })).ok) n++;
  return n;
}

// Visit close, patient did not confirm, a reminder already went (or failed): staff must phone. One task per appointment.
async function createUnansweredCallbacks(db, cfg) {
  const { rows } = await db.query(
    `SELECT a.id, a.request_id, a.patient_id, p.phone, sl.starts_at, coalesce(st.name_fa, st.name) AS doctor, coalesce(r.priority, 'P3') AS priority
     FROM appointments a
     JOIN slots sl ON sl.id = a.slot_id JOIN patients p ON p.id = a.patient_id JOIN staff st ON st.id = sl.provider_id
     LEFT JOIN requests r ON r.id = a.request_id
     WHERE a.status = 'confirmed' AND a.patient_confirmed_at IS NULL AND p.phone IS NOT NULL
       AND sl.starts_at > now() AND sl.starts_at <= now() + make_interval(hours => $1)
       AND EXISTS (SELECT 1 FROM sms_log s WHERE s.dedupe_key = 'reminder:' || a.id::text AND s.status IN ('sent', 'failed'))
       AND NOT EXISTS (SELECT 1 FROM callbacks c WHERE c.appointment_id = a.id)
     ORDER BY ${URGENCY_ORDER} LIMIT $2`, [cfg.callBefore, BATCH]);
  let n = 0;
  for (const a of rows) {
    const reason = `نوبت ساعت ${time(a.starts_at)} با ${a.doctor} هنوز از طرف بیمار تأیید نشده؛ لطفاً تماس بگیرید.`;
    const r = await db.query(
      `INSERT INTO callbacks (request_id, patient_id, phone, reason, priority, due_at, appointment_id)
       VALUES ($1, $2, $3, $4, $5, now(), $6) ON CONFLICT (appointment_id) WHERE appointment_id IS NOT NULL DO NOTHING RETURNING id`,
      [a.request_id, a.patient_id, a.phone, reason, a.priority, a.id]);
    if (r.rows[0]) n++;
  }
  return n;
}

// The patient answered (or the visit is no longer on): the task is no longer needed.
async function closeResolvedCallbacks(db) {
  const r = await db.query(
    `UPDATE callbacks c SET status = 'done', done_at = now()
     FROM appointments a JOIN slots sl ON sl.id = a.slot_id
     WHERE c.appointment_id = a.id AND c.status = 'open'
       AND (a.patient_confirmed_at IS NOT NULL OR a.status <> 'confirmed' OR sl.starts_at <= now()) RETURNING c.id`);
  return r.rows.length;
}

export async function runReminderJob(db, { gateway } = {}) {
  const expired = await expireStaleProposals(db);
  const cfg = await reminderSettings(db);
  if (!cfg.enabled) return { expired, reminders: 'off', sent: 0 };
  const closed = await closeResolvedCallbacks(db);
  const callbacks = await createUnansweredCallbacks(db, cfg);
  const { rows: [{ h }] } = await db.query(`SELECT extract(hour FROM now() AT TIME ZONE 'Asia/Tehran')::int AS h`);
  if (h < QUIET_FROM || h >= QUIET_TO) return { expired, reminders: 'quiet_hours', sent: 0, callbacks, closed };
  const { rows } = await db.query(
    `SELECT a.id FROM appointments a JOIN slots sl ON sl.id = a.slot_id LEFT JOIN requests r ON r.id = a.request_id
     WHERE a.status = 'confirmed' AND sl.starts_at > now() + make_interval(hours => $2) AND sl.starts_at <= now() + make_interval(hours => $1)
       AND NOT EXISTS (SELECT 1 FROM sms_log s WHERE s.dedupe_key = 'reminder:' || a.id::text)
     ORDER BY ${URGENCY_ORDER} LIMIT $3`, [cfg.hours, MIN_LEAD_H, BATCH]);
  const gw = gateway || gatewayFor();
  let sent = 0, failed = 0;
  for (const r of rows) {
    try { const x = await sendReminderSms(db, r.id, gw); if (x.ok && !x.duplicate) sent++; else if (!x.ok) failed++; }
    catch (e) { failed++; console.error('reminder failed:', e.message); }
  }
  // Second text: the first one went out long enough ago and the patient has not answered.
  const { rows: again } = await db.query(
    `SELECT a.id FROM appointments a JOIN slots sl ON sl.id = a.slot_id LEFT JOIN requests r ON r.id = a.request_id
     WHERE a.status = 'confirmed' AND a.patient_confirmed_at IS NULL AND sl.starts_at > now() + make_interval(hours => $2)
       AND EXISTS (SELECT 1 FROM sms_log s WHERE s.dedupe_key = 'reminder:' || a.id::text AND s.status = 'sent' AND s.sent_at <= now() - make_interval(hours => $1))
       AND NOT EXISTS (SELECT 1 FROM sms_log s WHERE s.dedupe_key = 'reminder2:' || a.id::text)
     ORDER BY ${URGENCY_ORDER} LIMIT $3`, [cfg.secondAfter, MIN_LEAD_H, BATCH]);
  let second = 0;
  for (const r of again) {
    try { const x = await sendReminderSms(db, r.id, gw, { again: true }); if (x.ok && !x.duplicate) second++; else if (!x.ok) failed++; }
    catch (e) { failed++; console.error('second reminder failed:', e.message); }
  }
  return { expired, reminders: 'on', due: rows.length, sent, second, failed, callbacks, closed };
}
