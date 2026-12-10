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

const tools = {
  async lookup_patient(b) {
    let rows;
    if (b.phone) ({ rows } = await db.query('SELECT id, first_name, last_name, language FROM patients WHERE phone = $1', [b.phone]));
    else if (b.name && b.date_of_birth) ({ rows } = await db.query(
      `SELECT id, first_name, last_name, language FROM patients
       WHERE lower(first_name || ' ' || last_name) = lower($1) AND date_of_birth = $2::date`, [b.name.trim(), b.date_of_birth]));
    else return bad('phone, or name + date_of_birth, is required');
    const p = rows[0];
    if (!p) return Response.json({ found: false });
    const [{ rows: upcoming }, { rows: care }] = await Promise.all([
      db.query(`SELECT a.id AS appointment_id, a.type, a.status, sl.starts_at AS start, st.name AS provider
                FROM appointments a JOIN slots sl ON sl.id = a.slot_id JOIN staff st ON st.id = sl.provider_id
                WHERE a.patient_id = $1 AND a.status IN ('proposed','confirmed') AND sl.starts_at > now() ORDER BY sl.starts_at`, [p.id]),
      db.query(`SELECT procedure_id, surgery_date, status, current_stage FROM patient_care
                WHERE patient_id = $1 AND status <> 'completed'`, [p.id]),
    ]);
    return Response.json({ found: true, patient_id: p.id, name: `${p.first_name} ${p.last_name}`, language: p.language,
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
      const { rows } = await db.query(
        `INSERT INTO patients (first_name, last_name, date_of_birth, phone, language)
         VALUES ($1, $2, $3::date, $4, coalesce($5, 'fa'))
         ON CONFLICT (phone) DO UPDATE SET phone = EXCLUDED.phone RETURNING id`,
        [p.first_name || null, p.last_name || null, p.date_of_birth || null, p.phone, p.language || null]);
      patientId = rows[0].id;
    }
    if (!patientId) return bad('patient_id, or patient with phone, is required');
    const r = await bookSlot(db, { slotId: b.slot_id, patientId, appointmentType: b.appointment_type || 'new_consultation',
                                   requestId: UUID.test(b.request_id || '') ? b.request_id : null, createdBy: 'agent', priority: b.priority || null });
    return Response.json(r.ok ? { ...r, patient_id: patientId } : r, { status: r.ok ? 200 : 409 });
  },

  async reschedule(b) {
    if (!UUID.test(b.appointment_id || '') || !UUID.test(b.new_slot_id || '')) return bad('appointment_id and new_slot_id are required');
    const r = await reschedule(db, { appointmentId: b.appointment_id, newSlotId: b.new_slot_id, createdBy: 'agent' });
    return Response.json(r, { status: r.ok ? 200 : 409 });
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
