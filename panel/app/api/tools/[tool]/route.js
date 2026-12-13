// A1 phone tools (docs/contracts.md). POST /api/tools/<tool> with header x-tools-secret.
// Agent bookings stay 'proposed' until staff confirm (unless auto-confirm P4 is on).
import { timingSafeEqual } from 'crypto';
import { db } from '@/lib/db.js';
import { findSlots, bookSlot, reschedule, createCallback } from '@/lib/scheduler.js';

export const dynamic = 'force-dynamic';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bad = (msg, status = 400) => Response.json({ error: msg }, { status });

function authorised(req) {
  const want = process.env.PHONE_TOOLS_SECRET || '';
  const got = req.headers.get('x-tools-secret') || '';
  return want.length > 0 && got.length === want.length && timingSafeEqual(Buffer.from(got), Buffer.from(want));
}

// Which agent switch (agent_settings) each tool belongs to. Off → 403 and the assistant hands over to staff.
// log_call_outcome has no switch: a call is always recorded.
const TOOL_AGENT = { lookup_patient: 'a1', create_callback: 'a1', find_slots: 'a4', book_slot: 'a4', reschedule: 'a4' };

// Same name with Persian/Arabic letter variants and spacing ignored
const norm = s => String(s || '').replace(/\u064A/g, 'ی').replace(/\u0643/g, 'ک').replace(/[\u200c\u200b]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

const tools = {
  // Caller ID alone is not proof of identity: appointments and surgery details come back only when the
  // date of birth matches too (verified: true). Otherwise the assistant asks for the date of birth.
  async lookup_patient(b) {
    let rows;
    const cols = `id, first_name, last_name, first_name_en, last_name_en, language, to_char(date_of_birth, 'YYYY-MM-DD') AS dob`;
    if (b.phone) ({ rows } = await db.query(`SELECT ${cols} FROM patients WHERE phone = $1`, [b.phone]));
    else if (b.name && b.date_of_birth) ({ rows } = await db.query(
      `SELECT ${cols} FROM patients
       WHERE lower($1) IN (lower(first_name || ' ' || last_name), lower(first_name_en || ' ' || last_name_en)) AND date_of_birth = $2::date`, [b.name.trim(), b.date_of_birth]));
    else return bad('phone, or name + date_of_birth, is required');
    const p = rows[0];
    if (!p) return Response.json({ found: false });
    const verified = !!(p.dob && b.date_of_birth && String(b.date_of_birth).slice(0, 10) === p.dob);
    if (!verified) {
      return Response.json({ found: true, verified: false, patient_id: p.id, name: p.first_name, language: p.language,
                             note: 'Ask for the date of birth and call again before saying anything about appointments or care.' });
    }
    const [{ rows: upcoming }, { rows: care }] = await Promise.all([
      db.query(`SELECT a.id AS appointment_id, a.type, a.status, sl.starts_at AS start, st.name AS provider
                FROM appointments a JOIN slots sl ON sl.id = a.slot_id JOIN staff st ON st.id = sl.provider_id
                WHERE a.patient_id = $1 AND a.status IN ('proposed','confirmed') AND sl.starts_at > now() ORDER BY sl.starts_at`, [p.id]),
      db.query(`SELECT procedure_id, surgery_date, status, current_stage FROM patient_care
                WHERE patient_id = $1 AND status <> 'completed'`, [p.id]),
    ]);
    return Response.json({ found: true, verified: true, patient_id: p.id, name: `${p.first_name} ${p.last_name}`, language: p.language,
                           upcoming_appointments: upcoming, active_care: care });
  },

  async find_slots(b) {
    if (!b.priority) return bad('priority is required');
    return Response.json(await findSlots(db, {
      priority: b.priority, appointmentType: b.appointment_type, patientId: UUID.test(b.patient_id || '') ? b.patient_id : null,
      preferredTimes: Array.isArray(b.preferred_times) ? b.preferred_times : null,
    }));
  },

  async book_slot(b) {
    if (!UUID.test(b.slot_id || '')) return bad('slot_id is required');
    let patientId = UUID.test(b.patient_id || '') ? b.patient_id : null;
    if (!patientId && b.patient && b.patient.phone) {
      const p = b.patient;
      const { rows: have } = await db.query(
        `SELECT id, first_name, last_name, first_name_en, last_name_en, to_char(date_of_birth, 'YYYY-MM-DD') AS dob FROM patients WHERE phone = $1`, [p.phone]);
      const ex = have[0];
      if (ex) {
        // The phone is already on a record. A different name or date of birth (a parent calling for a child, a wrong
        // number, a made-up story) never books on that record: staff call back instead.
        const differs = (given, known, latin) => !!given && !!known && norm(given) !== norm(known) && (!latin || norm(given) !== norm(latin));
        if (differs(p.first_name, ex.first_name, ex.first_name_en) || differs(p.last_name, ex.last_name, ex.last_name_en)
            || (p.date_of_birth && ex.dob && String(p.date_of_birth).slice(0, 10) !== ex.dob)) {
          const cb = await createCallback(db, {
            phone: p.phone, reason: 'نام یا تاریخ تولد با پرونده‌ی این شماره نمی‌خواند؛ نوبت ثبت نشد',
            priority: ['P2', 'P3', 'P4'].includes(b.priority) ? b.priority : 'P3', patientId: ex.id });
          return Response.json({ ok: false, error: 'name_mismatch', callback_id: cb.callback_id }, { status: 409 });
        }
        patientId = ex.id;
      } else {
        const { rows } = await db.query(
          `INSERT INTO patients (first_name, last_name, date_of_birth, phone, language)
           VALUES ($1, $2, $3::date, $4, coalesce($5, 'fa')) RETURNING id`,
          [p.first_name || null, p.last_name || null, p.date_of_birth || null, p.phone, p.language || null]);
        patientId = rows[0].id;
      }
    }
    if (!patientId) return bad('patient_id, or patient with phone, is required');
    const r = await bookSlot(db, { slotId: b.slot_id, patientId, appointmentType: b.appointment_type || 'new_consultation',
                                   requestId: UUID.test(b.request_id || '') ? b.request_id : null, createdBy: 'agent', priority: b.priority || null });
    return Response.json(r.ok ? { ...r, patient_id: patientId } : r, { status: r.ok ? 200 : 409 });
  },

  async reschedule(b) {
    if (!UUID.test(b.appointment_id || '') || !UUID.test(b.new_slot_id || '') || !UUID.test(b.patient_id || '')) {
      return bad('appointment_id, new_slot_id and patient_id are required');
    }
    // The old appointment stays until staff confirm the new one (reschedule() in lib/scheduler.js)
    const r = await reschedule(db, { appointmentId: b.appointment_id, newSlotId: b.new_slot_id, patientId: b.patient_id,
                                      priority: b.priority || null, createdBy: 'agent' });
    return Response.json(r, { status: r.ok ? 200 : r.error === 'not_your_appointment' ? 403 : 409 });
  },

  async create_callback(b) {
    if (!b.phone || !b.reason || !b.priority) return bad('phone, reason and priority are required');
    return Response.json(await createCallback(db, { phone: b.phone, reason: b.reason, priority: b.priority,
                                                     patientId: UUID.test(b.patient_id || '') ? b.patient_id : null }));
  },

  async log_call_outcome(b) {
    const outcomes = ['booked', 'answered', 'callback', 'emergency', 'dropped', 'missed', 'transferred'];
    if (!b.call_id || !outcomes.includes(b.outcome)) return bad('call_id and a valid outcome are required');
    await db.query(
      `INSERT INTO calls (external_id, from_phone, outcome, summary, transcript, started_at, ended_at)
       VALUES ($1, $2, $3, $4, $5, $6::timestamptz, $7::timestamptz)
       ON CONFLICT (external_id) DO UPDATE SET outcome = EXCLUDED.outcome, summary = coalesce(EXCLUDED.summary, calls.summary),
         transcript = coalesce(EXCLUDED.transcript, calls.transcript), ended_at = coalesce(EXCLUDED.ended_at, calls.ended_at)`,
      [b.call_id, b.from_phone || null, b.outcome, b.summary || null, b.transcript || null, b.started_at || null, b.ended_at || null]);
    return Response.json({ ok: true });
  },
};

export async function POST(req, { params }) {
  if (!authorised(req)) return bad('unauthorised', 401);
  const { tool } = await params;
  if (!tools[tool]) return bad('unknown tool: ' + tool, 404);
  const agent = TOOL_AGENT[tool];
  if (agent) {
    const { rows } = await db.query('SELECT enabled FROM agent_settings WHERE agent = $1', [agent]);
    if (!rows[0] || !rows[0].enabled) return Response.json({ error: 'agent_off', agent, message: 'This agent is switched off in the panel. Hand the caller to staff.' }, { status: 403 });
  }
  let body;
  try { body = await req.json(); } catch { return bad('body must be JSON'); }
  const started = Date.now();
  try {
    const res = await tools[tool](body || {});
    res.headers.set('x-elapsed-ms', String(Date.now() - started));
    return res;
  } catch (e) {
    console.error('tool error', tool, e);
    return bad('server error', 500);
  }
}
