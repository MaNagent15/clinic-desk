// A4 Scheduler: picks slots by priority and waiting time. Plain code, no LLM.
// Rules: a4-scheduler/README.md. Every function takes `db` with
//   db.query(sql, params) → { rows }   and   db.tx(async (tx) => ...) for a transaction.
// The panel passes a pg Pool wrapper (lib/db.js); the tests pass PGlite.

import { notifyBooked } from './sms.js';

export const PRIORITIES = ['P1', 'P2', 'P3', 'P4'];
const LEAD = "interval '2 hours'";          // normal slots: not sooner than 2 hours from now
const TODAY = "(now() AT TIME ZONE 'Asia/Tehran')::date";
const SLOT_DAY = "(fs.starts_at AT TIME ZONE 'Asia/Tehran')::date";

// Which appointment type fits a triaged request
export function appointmentTypeFor(request) {
  if (request.priority === 'P2') return 'urgent_review';
  if (request.type === 'post_op') return 'post_op_check';
  if (request.type === 'new_appointment') return 'new_consultation';
  return 'follow_up';
}

// Only these requests get slot offers. Cancels, questions, complaints and other chat get none (P1 never does).
const SLOT_REQUEST_TYPES = ['new_appointment', 'reschedule', 'post_op', 'urgent'];
export function offersSlots(request) {
  if (request.priority === 'P1') return false;
  return request.priority === 'P2' || SLOT_REQUEST_TYPES.includes(request.type);
}

async function typeInfo(db, appointmentType) {
  const { rows } = await db.query('SELECT id, minutes, provider_role FROM appointment_types WHERE id = $1', [appointmentType]);
  if (!rows[0]) throw new Error('unknown appointment type: ' + appointmentType);
  return rows[0];
}

// Post-op checks go to the patient's own surgeon first
async function preferredProvider(db, patientId, appointmentType) {
  if (!patientId || !['post_op_check', 'urgent_review'].includes(appointmentType)) return null;
  const { rows } = await db.query(
    `SELECT surgeon_id FROM patient_care WHERE patient_id = $1 AND status <> 'completed'
     ORDER BY surgery_date DESC LIMIT 1`, [patientId]);
  return rows[0] ? rows[0].surgeon_id : null;
}

async function querySlots(db, { where, params, preferred, limit }) {
  const sql = `
    SELECT fs.id AS slot_id, fs.starts_at AS start, fs.provider, fs.provider_fa, fs.provider_id, fs.kind, fs.minutes
    FROM free_slots fs
    WHERE ${where.join(' AND ')}
    ORDER BY (fs.provider_id = $${params.length + 1}) DESC NULLS LAST, fs.starts_at
    LIMIT ${Number(limit)}`;
  const { rows } = await db.query(sql, [...params, preferred]);
  return rows.map(r => ({ ...r, start: new Date(r.start).toISOString() }));
}

/**
 * Find up to `limit` free slots for a request.
 * Returns { options, status: 'proposed' | 'callback' | 'waitlist' | 'none', reason }
 * (shape from docs/contracts.md, "Booking (A4)"). Reasons are in Persian for staff.
 */
export async function findSlots(db, { priority, appointmentType, patientId = null, area = null, preferredTimes = null, limit = 3 }) {
  if (!PRIORITIES.includes(priority)) throw new Error('priority must be P1–P4');
  if (priority === 'P1') {
    return { options: [], status: 'none', reason: 'P1: نوبت داده نمی‌شود؛ بیمار باید با ۱۱۵ تماس بگیرد.' };
  }
  appointmentType = appointmentType || (priority === 'P2' ? 'urgent_review' : 'new_consultation');
  const t = await typeInfo(db, appointmentType);
  const preferred = await preferredProvider(db, patientId, appointmentType);

  const base = ['fs.role = $1', 'fs.minutes >= $2'];
  const params = [t.provider_role, t.minutes];
  if (area) { params.push(area); base.push(`$${params.length} = ANY (fs.areas)`); }

  const withTimes = (where, p) => {
    if (!preferredTimes || !preferredTimes.length) return null;
    const ors = preferredTimes.map((pt, i) => {
      p.push(pt.from, pt.to);
      return `(fs.starts_at >= $${p.length - 1}::timestamptz AND fs.starts_at < $${p.length}::timestamptz)`;
    });
    return [...where, '(' + ors.join(' OR ') + ')'];
  };

  const run = async (extra, note) => {
    const where = [...base, ...extra];
    const p = [...params];
    const timed = withTimes(where, p);
    if (timed) {
      const hit = await querySlots(db, { where: timed, params: p, preferred, limit });
      if (hit.length) return { options: hit, note: note + ' در بازه‌ی زمانی دلخواه بیمار' };
    }
    const all = await querySlots(db, { where, params, preferred, limit });
    return { options: all, note: timed ? note + ' (در بازه‌ی دلخواه بیمار وقتی نبود)' : note };
  };

  if (priority === 'P2') {
    // Today's urgent slots (held for P2), then any other free slot today. Never a far-away day.
    let r = await run([`fs.kind = 'urgent'`, `${SLOT_DAY} = ${TODAY}`, 'fs.starts_at > now()'], 'وقت فوری امروز');
    if (!r.options.length) {
      r = await run([`fs.kind = 'normal'`, `${SLOT_DAY} = ${TODAY}`, "fs.starts_at > now() + interval '30 minutes'"], 'وقت عادی خالی امروز');
    }
    if (r.options.length) return { options: r.options, status: 'proposed', reason: 'P2: ' + r.note };
    return { options: [], status: 'callback', reason: 'P2: وقت امروز نمانده؛ همکاران باید ظرف ۱ ساعت با بیمار تماس بگیرند.' };
  }

  const open = [`(fs.kind = 'normal' OR fs.release_at <= now())`, `fs.starts_at > now() + ${LEAD}`];
  if (priority === 'P3') {
    const r = await run([...open, "fs.starts_at < now() + interval '7 days'"], 'اولین وقت‌های خالی در ۷ روز آینده');
    if (r.options.length) return { options: r.options, status: 'proposed', reason: 'P3: ' + r.note };
    return { options: [], status: 'waitlist', reason: 'P3: در ۷ روز آینده وقت خالی نیست؛ بیمار در لیست انتظار قرار می‌گیرد.' };
  }
  const r = await run(open, 'اولین وقت‌های خالی');
  if (r.options.length) return { options: r.options, status: 'proposed', reason: 'P4: ' + r.note };
  return { options: [], status: 'waitlist', reason: 'P4: وقت خالی پیدا نشد؛ لیست انتظار.' };
}

async function logAction(db, staffId, action, table, id, note = null) {
  if (!staffId) return;
  await db.query(
    'INSERT INTO staff_actions (staff_id, action, target_table, target_id, note) VALUES ($1, $2, $3, $4, $5)',
    [staffId, action, table, id, note]);
}

// Every status change of an appointment goes here: who, from what, to what.
export async function logStatus(db, appointmentId, from, to, actor, staffId = null, note = null) {
  await db.query(
    `INSERT INTO appointment_history (appointment_id, from_status, to_status, actor, staff_id, note) VALUES ($1, $2, $3, $4, $5, $6)`,
    [appointmentId, from, to, actor, staffId, note]);
}

async function autoConfirmP4(db) {
  const { rows } = await db.query(`SELECT enabled, options FROM agent_settings WHERE agent = 'a4'`);
  return !!(rows[0] && rows[0].options && rows[0].options.auto_confirm_p4);
}

/**
 * Book a slot. Staff bookings are confirmed at once (a human decided).
 * Agent bookings stay 'proposed' until staff confirm, unless a4.options.auto_confirm_p4 and priority P4.
 * Double booking is blocked by the unique index one_booking_per_slot → { ok: false, error: 'slot_taken' }.
 */
export async function bookSlot(db, { slotId, patientId, appointmentType, requestId = null, createdBy = 'agent', staffId = null, priority = null, sendSms = true }) {
  const t = await typeInfo(db, appointmentType);
  const { rows: s } = await db.query(
    `SELECT sl.id, sl.minutes, sl.starts_at <= now() AS past, st.role, sl.kind,
            (sl.release_at IS NOT NULL AND sl.release_at > now()) AS held
     FROM slots sl JOIN staff st ON st.id = sl.provider_id WHERE sl.id = $1`, [slotId]);
  if (!s[0]) return { ok: false, error: 'slot_not_found' };
  if (s[0].past) return { ok: false, error: 'slot_in_past' };
  // Agents follow the priority rules on the server too; staff may book anything.
  if (createdBy === 'agent') {
    if (priority === 'P1') return { ok: false, error: 'p1_no_booking' };
    if (s[0].kind === 'urgent' && s[0].held && priority !== 'P2') return { ok: false, error: 'urgent_slot_held' };
  }
  if (s[0].minutes < t.minutes || s[0].role !== t.provider_role) return { ok: false, error: 'slot_does_not_fit_type' };

  let status = 'proposed';
  if (createdBy === 'staff') status = 'confirmed';
  else if (priority === 'P4' && await autoConfirmP4(db)) status = 'confirmed';

  try {
    const res = await db.tx(async tx => {
      const { rows } = await tx.query(
        `INSERT INTO appointments (slot_id, patient_id, request_id, type, status, created_by, confirmed_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, status`,
        [slotId, patientId, requestId, appointmentType, status, createdBy, status === 'confirmed' ? staffId : null]);
      if (requestId) {
        await tx.query(`UPDATE requests SET status = 'in_progress' WHERE id = $1 AND status IN ('new', 'waitlist', 'waiting_patient')`, [requestId]);
      }
      await logAction(tx, staffId, 'book_appointment', 'appointments', rows[0].id, status);
      await logStatus(tx, rows[0].id, null, status, createdBy, staffId);
      return { ok: true, appointment_id: rows[0].id, status: rows[0].status };
    });
    // Text message only after the booking is saved, and only if a person (or the P4 rule) confirmed it.
    if (res.ok && res.status === 'confirmed' && sendSms) await notifyBooked(db, res.appointment_id);
    return res;
  } catch (e) {
    if (e.code === '23505' || /one_booking_per_slot|duplicate key/.test(e.message)) return { ok: false, error: 'slot_taken' };
    throw e;
  }
}

// Confirming an agent's move also cancels the appointment it replaces, in the same transaction.
export async function confirmAppointment(db, { appointmentId, staffId }) {
  const r = await db.tx(async tx => {
    const { rows } = await tx.query(
      `UPDATE appointments SET status = 'confirmed', confirmed_by = $2 WHERE id = $1 AND status = 'proposed' RETURNING id, replaces_id`,
      [appointmentId, staffId]);
    if (!rows[0]) return { ok: false };
    await logAction(tx, staffId, 'confirm_appointment', 'appointments', appointmentId);
    if (rows[0].replaces_id) {
      const old = await tx.query(
        `UPDATE appointments SET status = 'cancelled' WHERE id = $1 AND status IN ('proposed', 'confirmed') RETURNING id`,
        [rows[0].replaces_id]);
      if (old.rows[0]) {
        await logAction(tx, staffId, 'cancel_replaced_appointment', 'appointments', rows[0].replaces_id, 'replaced by ' + appointmentId);
        await logStatus(tx, rows[0].replaces_id, null, 'cancelled', 'staff', staffId, 'replaced by a new time');
      }
    }
    await logStatus(tx, appointmentId, 'proposed', 'confirmed', 'staff', staffId);
    return { ok: true, replaced: !!rows[0].replaces_id };
  });
  if (r.ok) await notifyBooked(db, appointmentId);
  return r;
}

// actor: 'staff' (default) or 'patient' (from the private link). Returns the slot that was freed.
export async function cancelAppointment(db, { appointmentId, staffId = null, note = null, actor = 'staff' }) {
  const { rows } = await db.query(
    `UPDATE appointments a SET status = 'cancelled' FROM (SELECT id, status FROM appointments WHERE id = $1 FOR UPDATE) o
     WHERE a.id = o.id AND a.status IN ('proposed', 'confirmed') RETURNING a.slot_id, o.status AS old_status`,
    [appointmentId]);
  if (rows[0]) {
    await logAction(db, staffId, actor === 'patient' ? 'patient_cancel_appointment' : 'cancel_appointment', 'appointments', appointmentId, note);
    await logStatus(db, appointmentId, rows[0].old_status, 'cancelled', actor, staffId, note);
  }
  return { ok: !!rows[0], slot_id: rows[0]?.slot_id };
}

// After the visit time, staff mark a confirmed appointment as done or as a no-show.
export async function closeAppointment(db, { appointmentId, outcome, staffId = null }) {
  if (!['done', 'no_show'].includes(outcome)) return { ok: false, error: 'bad_outcome' };
  const { rows } = await db.query(
    `UPDATE appointments a SET status = $2 FROM slots s
     WHERE a.id = $1 AND s.id = a.slot_id AND a.status = 'confirmed' AND s.starts_at <= now() RETURNING a.id`, [appointmentId, outcome]);
  if (!rows[0]) return { ok: false, error: 'not_closable' };
  await logAction(db, staffId, 'appointment_' + outcome, 'appointments', appointmentId);
  await logStatus(db, appointmentId, 'confirmed', outcome, 'staff', staffId);
  return { ok: true };
}

// A proposal nobody confirmed in time. The time slot is free again (the unique index ignores 'expired').
export async function expireAppointment(db, { appointmentId, staffId = null, note = null, actor = 'system' }) {
  const { rows } = await db.query(
    `UPDATE appointments SET status = 'expired' WHERE id = $1 AND status = 'proposed' RETURNING id`, [appointmentId]);
  if (!rows[0]) return { ok: false, error: 'not_proposed' };
  await logStatus(db, appointmentId, 'proposed', 'expired', actor, staffId, note);
  return { ok: true };
}

// Move an appointment to a new slot. The new booking and the change happen together or not at all.
// Staff move: the new appointment is confirmed and the old one cancelled at once.
// Agent move: the new appointment is proposed and the old one stays until staff confirm (replaces_id).
// An agent may only move its own caller's appointment: pass patientId.
export async function reschedule(db, { appointmentId, newSlotId, patientId = null, priority = null, requestId = null, createdBy = 'agent', staffId = null }) {
  const { rows } = await db.query(
    `SELECT id, patient_id, request_id, type, status FROM appointments WHERE id = $1`, [appointmentId]);
  const old = rows[0];
  if (!old || !['proposed', 'confirmed'].includes(old.status)) return { ok: false, error: 'appointment_not_active' };
  if (createdBy === 'agent' && (!patientId || old.patient_id !== patientId)) return { ok: false, error: 'not_your_appointment' };
  const { rows: pending } = await db.query(
    `SELECT 1 FROM appointments WHERE replaces_id = $1 AND status = 'proposed'`, [appointmentId]);
  if (pending[0]) return { ok: false, error: 'move_pending' };
  try {
    const out = await db.tx(async tx => {
      const r = await bookSlot(tx, { slotId: newSlotId, patientId: old.patient_id, appointmentType: old.type,
                                      requestId: requestId || old.request_id, createdBy, staffId, priority, sendSms: false });
      if (!r.ok) throw Object.assign(new Error(r.error), { bookError: r.error });
      if (r.status === 'confirmed') {
        await tx.query(`UPDATE appointments SET status = 'cancelled' WHERE id = $1`, [appointmentId]);
        await logStatus(tx, appointmentId, old.status, 'cancelled', createdBy, staffId, 'moved to a new time');
      } else {
        await tx.query(`UPDATE appointments SET replaces_id = $1 WHERE id = $2`, [appointmentId, r.appointment_id]);
      }
      await logAction(tx, staffId, 'reschedule_appointment', 'appointments', r.appointment_id, 'from ' + appointmentId);
      return { ...r, old_appointment_id: appointmentId, old_kept_until_confirmed: r.status !== 'confirmed' };
    });
    if (out.ok && out.status === 'confirmed') await notifyBooked(db, out.appointment_id);
    return out;
  } catch (e) {
    if (e.bookError) return { ok: false, error: e.bookError };
    throw e;
  }
}

// Staff call-back. P1 now, P2 within 1 hour, P3 within a day, P4 within two days.
export async function createCallback(db, { phone, reason, priority, requestId = null, patientId = null }) {
  const due = { P1: '0 minutes', P2: '1 hour', P3: '24 hours', P4: '48 hours' }[priority];
  if (!due) throw new Error('priority must be P1–P4');
  const { rows } = await db.query(
    `INSERT INTO callbacks (request_id, patient_id, phone, reason, priority, due_at)
     VALUES ($1, $2, $3, $4, $5, now() + $6::interval) RETURNING id, due_at`,
    [requestId, patientId, phone, reason, priority, due]);
  return { ok: true, callback_id: rows[0].id, due_at: new Date(rows[0].due_at).toISOString() };
}

export const MAX_CALLBACK_TRIES = 3;

// "No answer": try again later (P1 15 min, P2 30 min, P3 4 hours, P4 24 hours). After 3 tries the call-back
// closes and the request is marked unreachable; it stays in the queue until staff close it.
export async function callbackNoAnswer(db, { callbackId, staffId = null }) {
  return db.tx(async tx => {
    const { rows } = await tx.query(
      `UPDATE callbacks SET attempts = attempts + 1,
         status = CASE WHEN attempts + 1 >= ${MAX_CALLBACK_TRIES} THEN 'no_answer' ELSE 'open' END,
         due_at = CASE WHEN attempts + 1 >= ${MAX_CALLBACK_TRIES} THEN due_at ELSE now() +
                  CASE priority WHEN 'P1' THEN interval '15 minutes' WHEN 'P2' THEN interval '30 minutes'
                                WHEN 'P3' THEN interval '4 hours' ELSE interval '24 hours' END END,
         done_by = CASE WHEN attempts + 1 >= ${MAX_CALLBACK_TRIES} THEN $2::uuid ELSE done_by END,
         done_at = CASE WHEN attempts + 1 >= ${MAX_CALLBACK_TRIES} THEN now() ELSE done_at END
       WHERE id = $1 AND status = 'open' RETURNING attempts, status, request_id, due_at`, [callbackId, staffId]);
    const c = rows[0];
    if (!c) return { ok: false, error: 'callback_not_open' };
    const unreachable = c.status === 'no_answer';
    if (unreachable && c.request_id) {
      await tx.query(`UPDATE requests SET unreachable_at = now() WHERE id = $1 AND status <> 'done'`, [c.request_id]);
    }
    await logAction(tx, staffId, unreachable ? 'callback_unreachable' : 'callback_no_answer', 'callbacks', callbackId, 'try ' + c.attempts);
    return { ok: true, attempts: Number(c.attempts), unreachable, due_at: new Date(c.due_at).toISOString() };
  });
}

// For a triaged request: what A4 offers, and the call-back or waitlist when there is no slot.
// A reschedule request offers times for the patient's next appointment (`moving`), not a second booking.
export async function proposeForRequest(db, requestId) {
  const { rows } = await db.query(
    `SELECT r.id, r.priority, r.type, r.patient_id, p.phone FROM requests r LEFT JOIN patients p ON p.id = r.patient_id WHERE r.id = $1`,
    [requestId]);
  const r = rows[0];
  if (!r) throw new Error('request not found');
  if (!offersSlots(r)) {
    return { options: [], status: 'none', reason: 'این نوع درخواست نوبت نمی‌خواهد.', appointment_type: null, moving: null };
  }
  let moving = null;
  if (r.type === 'reschedule' && r.patient_id) {
    const { rows: m } = await db.query(
      `SELECT a.id, a.type, sl.starts_at FROM appointments a JOIN slots sl ON sl.id = a.slot_id
       WHERE a.patient_id = $1 AND a.status IN ('proposed', 'confirmed') AND sl.starts_at > now()
       ORDER BY sl.starts_at LIMIT 1`, [r.patient_id]);
    moving = m[0] || null;
  }
  const appointmentType = moving ? moving.type : appointmentTypeFor(r);
  const result = await findSlots(db, { priority: r.priority, appointmentType, patientId: r.patient_id });
  return { ...result, appointment_type: appointmentType, moving };
}
