// What a patient can do through the private appointment link: look, confirm, cancel.
// The link is the only key. State changes are single guarded UPDATEs, so a repeated click or a second device changes nothing twice.
import { cancelAppointment, logStatus } from './scheduler.js';

export const validToken = t => /^[A-Za-z0-9_-]{20,64}$/.test(t || '');

export async function linkView(db, token) {
  if (!validToken(token)) return null;
  const { rows } = await db.query(
    `SELECT a.id, a.status, a.patient_confirmed_at, sl.starts_at, sl.starts_at > now() AS future, p.first_name,
            coalesce(st.name_fa, st.name) AS doctor, a.type
     FROM appointment_links l JOIN appointments a ON a.id = l.appointment_id JOIN slots sl ON sl.id = a.slot_id
          JOIN staff st ON st.id = sl.provider_id JOIN patients p ON p.id = a.patient_id
     WHERE l.token = $1`, [token]);
  return rows[0] || null;
}

// → 'confirmed' | 'already' | 'unavailable'
export async function patientConfirm(db, token) {
  const v = await linkView(db, token);
  if (!v) return 'unavailable';
  const { rows } = await db.query(
    `UPDATE appointments a SET patient_confirmed_at = now() FROM slots s
     WHERE a.id = $1 AND s.id = a.slot_id AND a.status = 'confirmed' AND a.patient_confirmed_at IS NULL AND s.starts_at > now() RETURNING a.id`, [v.id]);
  if (rows[0]) {
    await logStatus(db, v.id, 'confirmed', 'confirmed', 'patient', null, 'patient confirmed the visit');
    return 'confirmed';
  }
  const again = await linkView(db, token);
  return again && again.status === 'confirmed' && again.patient_confirmed_at ? 'already' : 'unavailable';
}

// → 'cancelled' | 'already' | 'unavailable'
export async function patientCancel(db, token) {
  const v = await linkView(db, token);
  if (!v || !v.future) return 'unavailable';
  const r = await cancelAppointment(db, { appointmentId: v.id, actor: 'patient', note: 'cancelled by the patient through the link' });
  if (r.ok) return 'cancelled';
  const again = await linkView(db, token);
  return again && again.status === 'cancelled' ? 'already' : 'unavailable';
}
