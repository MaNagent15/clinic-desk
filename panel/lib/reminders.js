// Stage 2 of the SMS module: the reminder before the visit, and housekeeping for proposals nobody confirmed.
// An outside timer (n8n, every ~10 minutes) calls POST /api/reminders. Running it twice sends nothing twice
// (sms_log.dedupe_key is unique). Settings live in agent_settings a4.options: reminders (default off), reminder_hours (default 24).
import { sendReminderSms, gatewayFor } from './sms.js';
import { expireAppointment } from './scheduler.js';

const QUIET_FROM = 8, QUIET_TO = 20;        // Tehran hours in which a text may go out
const MIN_LEAD_H = 2;                        // a visit that starts sooner than this gets no reminder
const BATCH = 200;

export async function reminderSettings(db) {
  const { rows } = await db.query(`SELECT options FROM agent_settings WHERE agent = 'a4'`);
  const o = rows[0]?.options || {};
  const hours = Number(o.reminder_hours);
  return { enabled: o.reminders === true, hours: [12, 24, 48].includes(hours) ? hours : 24 };
}

// Proposals whose visit time has passed: expired, the time is free again. Always runs (housekeeping).
export async function expireStaleProposals(db) {
  const { rows } = await db.query(
    `SELECT a.id FROM appointments a JOIN slots sl ON sl.id = a.slot_id WHERE a.status = 'proposed' AND sl.starts_at <= now() LIMIT $1`, [BATCH]);
  let n = 0;
  for (const r of rows) if ((await expireAppointment(db, { appointmentId: r.id, note: 'زمان نوبت گذشت و کسی تأیید نکرد' })).ok) n++;
  return n;
}

export async function runReminderJob(db, { gateway } = {}) {
  const expired = await expireStaleProposals(db);
  const cfg = await reminderSettings(db);
  if (!cfg.enabled) return { expired, reminders: 'off', sent: 0 };
  const { rows: [{ h }] } = await db.query(`SELECT extract(hour FROM now() AT TIME ZONE 'Asia/Tehran')::int AS h`);
  if (h < QUIET_FROM || h >= QUIET_TO) return { expired, reminders: 'quiet_hours', sent: 0 };
  const { rows } = await db.query(
    `SELECT a.id FROM appointments a JOIN slots sl ON sl.id = a.slot_id
     WHERE a.status = 'confirmed' AND sl.starts_at > now() + make_interval(hours => $2) AND sl.starts_at <= now() + make_interval(hours => $1)
       AND NOT EXISTS (SELECT 1 FROM sms_log s WHERE s.dedupe_key = 'reminder:' || a.id::text)
     ORDER BY sl.starts_at LIMIT $3`, [cfg.hours, MIN_LEAD_H, BATCH]);
  const gw = gateway || gatewayFor();
  let sent = 0, failed = 0;
  for (const r of rows) {
    try { const x = await sendReminderSms(db, r.id, gw); if (x.ok && !x.duplicate) sent++; else if (!x.ok) failed++; }
    catch (e) { failed++; console.error('reminder failed:', e.message); }
  }
  return { expired, reminders: 'on', due: rows.length, sent, failed };
}
