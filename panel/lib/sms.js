// SMS module: the text of each message, the log, sending through a replaceable gateway, retry.
// Rules: one message per event (dedupe_key is unique), a failed send never breaks a booking, no medical details in the text.
// The gateway is chosen by SMS_GATEWAY (default 'demo'). Add a real one in sms-gateways/ and list it in GATEWAYS.
import { randomBytes } from 'node:crypto';
import { dateLong, time } from './format.js';
import { BRAND } from './brand.js';
import { demoGateway, failingGateway } from './sms-gateways/demo.js';
import { melipayamakGateway } from './sms-gateways/melipayamak.js';

const GATEWAYS = { demo: demoGateway, 'demo-fail': failingGateway, melipayamak: melipayamakGateway };
export const MAX_ATTEMPTS = 5;
const CLINIC = BRAND.name;

export function gatewayFor(name = process.env.SMS_GATEWAY || 'demo') {
  const g = GATEWAYS[name];
  if (!g) throw new Error('Unknown SMS gateway: ' + name);
  return g;
}

export const publicUrl = () => (process.env.PUBLIC_URL || 'https://clinic.mangorope.ir').replace(/\/$/, '');
export const apptLinkUrl = token => `${publicUrl()}/appt/${token}`;

// The patient's link for an appointment: created once, valid until the appointment starts.
export async function ensureLink(db, appointmentId, startsAt) {
  const token = randomBytes(24).toString('base64url');   // 32 characters, not guessable
  await db.query(
    `INSERT INTO appointment_links (appointment_id, token, expires_at) VALUES ($1, $2, $3) ON CONFLICT (appointment_id) DO NOTHING`,
    [appointmentId, token, startsAt]);
  const { rows } = await db.query(`SELECT token FROM appointment_links WHERE appointment_id = $1`, [appointmentId]);
  return rows[0].token;
}

export function bookingText({ doctor, startsAt, url }) {
  return `${CLINIC}\nنوبت شما با ${doctor} روز ${dateLong(startsAt)} ساعت ${time(startsAt)} ثبت شد.\nمشاهده، تأیید یا لغو نوبت: ${url}`;
}

export function reminderText({ doctor, startsAt, url }) {
  return `${CLINIC}\nیادآوری: نوبت شما با ${doctor} روز ${dateLong(startsAt)} ساعت ${time(startsAt)} است.\nتأیید یا لغو نوبت: ${url}`;
}

export function reminderAgainText({ doctor, startsAt, url }) {
  return `${CLINIC}\nنوبت شما با ${doctor} روز ${dateLong(startsAt)} ساعت ${time(startsAt)} هنوز تأیید نشده است.\nلطفاً تأیید یا لغو کنید: ${url}`;
}

// Send one attempt for a log row. Safe to call twice at once: only one caller wins the row.
async function deliver(db, smsId, gateway) {
  const { rows } = await db.query(
    `UPDATE sms_log SET status = 'sending', attempts = attempts + 1, last_attempt_at = now()
     WHERE id = $1 AND status IN ('queued', 'failed') AND attempts < $2 RETURNING to_phone, body`, [smsId, MAX_ATTEMPTS]);
  if (!rows[0]) return { ok: false, error: 'not_sendable' };
  let r;
  try { r = await gateway.send({ to: rows[0].to_phone, text: rows[0].body }); }
  catch (e) { r = { ok: false, error: String(e.message || e).slice(0, 200) }; }
  await db.query(`INSERT INTO sms_attempts (sms_id, ok, error) VALUES ($1, $2, $3)`, [smsId, !!r.ok, r.ok ? null : String(r.error || 'unknown').slice(0, 200)]);
  await db.query(
    `UPDATE sms_log SET status = $2, provider = $3, provider_ref = $4, error = $5, sent_at = CASE WHEN $2 = 'sent' THEN now() END WHERE id = $1`,
    [smsId, r.ok ? 'sent' : 'failed', gateway.name, r.ref || null, r.ok ? null : String(r.error || 'unknown').slice(0, 200)]);
  return r.ok ? { ok: true } : { ok: false, error: r.error || 'unknown' };
}

// "Your appointment is booked": only for a confirmed appointment in the future, only once.
export async function sendBookingSms(db, appointmentId, gateway = gatewayFor()) {
  const { rows } = await db.query(
    `SELECT a.id, a.status, a.patient_id, p.phone, sl.starts_at, sl.starts_at > now() AS future, coalesce(st.name_fa, st.name) AS doctor
     FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN slots sl ON sl.id = a.slot_id JOIN staff st ON st.id = sl.provider_id
     WHERE a.id = $1`, [appointmentId]);
  const a = rows[0];
  if (!a || a.status !== 'confirmed' || !a.future) return { ok: false, skipped: 'not_confirmed_or_past' };
  const token = await ensureLink(db, a.id, a.starts_at);
  const body = bookingText({ doctor: a.doctor, startsAt: a.starts_at, url: apptLinkUrl(token) });
  const claim = await db.query(
    `INSERT INTO sms_log (appointment_id, patient_id, to_phone, kind, body, status, error, dedupe_key)
     VALUES ($1, $2, $3, 'booking', $4, $5, $6, $7) ON CONFLICT (dedupe_key) DO NOTHING RETURNING id`,
    [a.id, a.patient_id, a.phone, body, a.phone ? 'queued' : 'skipped', a.phone ? null : 'no_phone', 'booking:' + a.id]);
  if (!claim.rows[0]) return { ok: true, duplicate: true };
  if (!a.phone) return { ok: false, skipped: 'no_phone' };
  return deliver(db, claim.rows[0].id, gateway);
}

// Reminder before the visit: only for a confirmed appointment still in the future, only once (dedupe key reminder:<id>).
export async function sendReminderSms(db, appointmentId, gateway = gatewayFor(), { again = false } = {}) {
  const { rows } = await db.query(
    `SELECT a.id, a.status, a.patient_id, p.phone, sl.starts_at, sl.starts_at > now() AS future, coalesce(st.name_fa, st.name) AS doctor
     FROM appointments a JOIN patients p ON p.id = a.patient_id JOIN slots sl ON sl.id = a.slot_id JOIN staff st ON st.id = sl.provider_id
     WHERE a.id = $1`, [appointmentId]);
  const a = rows[0];
  if (!a || a.status !== 'confirmed' || !a.future) return { ok: false, skipped: 'not_confirmed_or_past' };
  const token = await ensureLink(db, a.id, a.starts_at);
  const body = (again ? reminderAgainText : reminderText)({ doctor: a.doctor, startsAt: a.starts_at, url: apptLinkUrl(token) });
  const claim = await db.query(
    `INSERT INTO sms_log (appointment_id, patient_id, to_phone, kind, body, status, error, dedupe_key)
     VALUES ($1, $2, $3, 'reminder', $4, $5, $6, $7) ON CONFLICT (dedupe_key) DO NOTHING RETURNING id`,
    [a.id, a.patient_id, a.phone, body, a.phone ? 'queued' : 'skipped', a.phone ? null : 'no_phone', (again ? 'reminder2:' : 'reminder:') + a.id]);
  if (!claim.rows[0]) return { ok: true, duplicate: true };
  if (!a.phone) return { ok: false, skipped: 'no_phone' };
  return deliver(db, claim.rows[0].id, gateway);
}

// Called after a booking or confirmation is saved. Any failure here is swallowed: the booking stands.
export async function notifyBooked(db, appointmentId) {
  try { return await sendBookingSms(db, appointmentId); }
  catch (e) { console.error('sms notify failed:', e.message); return { ok: false, error: 'exception' }; }
}

// Staff press "try again" on a failed message.
export async function retrySms(db, smsId, gateway = gatewayFor()) {
  return deliver(db, smsId, gateway);
}
