// A4 scheduler tests (docs/test-scenarios.md, A4) on PGlite: in-memory Postgres with the real schema and seed.
// The clock is fixed by replacing now(), so results do not depend on the day the tests run.
// Run: cd panel && npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { dirname, join } from 'path';
import { createRequire } from 'module';
import { findSlots, bookSlot, reschedule, createCallback, proposeForRequest, confirmAppointment, callbackNoAnswer, offersSlots } from '../../panel/lib/scheduler.js';

const here = dirname(fileURLToPath(import.meta.url));
// PGlite is a dev dependency of panel/
const { PGlite } = await import(pathToFileURL(createRequire(join(here, '..', '..', 'panel', 'package.json')).resolve('@electric-sql/pglite')).href);
const dbDir = join(here, '..', '..', 'database');
const SATURDAY = '2026-12-12';   // a full working day in Tehran

// Fresh database with the clock at a Tehran date and time
async function freshDb(day = SATURDAY, time = '10:00') {
  const pg = new PGlite();
  await setClock(pg, day, time);
  for (const f of ['schema.sql', 'seed/01_setup.sql', 'seed/02_patients.sql', 'seed/03_slots.sql', 'seed/04_activity.sql']) {
    await pg.exec(readFileSync(join(dbDir, f), 'utf8'));
  }
  const db = {
    query: (sql, params) => pg.query(sql, params),
    tx: fn => pg.transaction(t => { const self = { query: (s, p) => t.query(s, p), tx: f => f(self) }; return fn(self); }),
    pg,
  };
  return db;
}

async function setClock(pg, day, time) {
  await pg.exec(`CREATE OR REPLACE FUNCTION public.now() RETURNS timestamptz LANGUAGE sql STABLE AS
    $$ SELECT (date '${day}' + time '${time}') AT TIME ZONE 'Asia/Tehran' $$;
    SET search_path = public, pg_catalog;`);
}

const tehranDay = iso => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Tehran' });
const patient = async (db, phone) => (await db.query('SELECT id FROM patients WHERE phone = $1', [phone])).rows[0].id;

test('P1 gets no slot', async () => {
  const db = await freshDb();
  const r = await findSlots(db, { priority: 'P1', appointmentType: 'urgent_review' });
  assert.equal(r.status, 'none');
  assert.equal(r.options.length, 0);
});

test('A4-1: P2 before 12:00 → urgent slot today', async () => {
  const db = await freshDb(SATURDAY, '10:00');
  const r = await findSlots(db, { priority: 'P2', appointmentType: 'urgent_review' });
  assert.equal(r.status, 'proposed');
  assert.ok(r.options.length > 0);
  for (const o of r.options) {
    assert.equal(o.kind, 'urgent');
    assert.equal(tehranDay(o.start), SATURDAY);
  }
});

test('A4-2: P2 when today is full → call-back, never a far-away slot', async () => {
  const db = await freshDb(SATURDAY, '10:00');
  // Fill every free surgeon slot today
  await db.query(`
    INSERT INTO appointments (slot_id, patient_id, type, status, created_by)
    SELECT fs.id, (SELECT id FROM patients LIMIT 1), 'urgent_review', 'confirmed', 'staff'
    FROM free_slots fs WHERE fs.role = 'surgeon' AND (fs.starts_at AT TIME ZONE 'Asia/Tehran')::date = date '${SATURDAY}'`);
  const r = await findSlots(db, { priority: 'P2', appointmentType: 'urgent_review' });
  assert.equal(r.status, 'callback');
  assert.equal(r.options.length, 0);
});

test('A4-2b: P2 late in the day → only today, else call-back', async () => {
  const db = await freshDb(SATURDAY, '16:45');
  const r = await findSlots(db, { priority: 'P2', appointmentType: 'urgent_review' });
  for (const o of r.options) assert.equal(tehranDay(o.start), SATURDAY);
  if (!r.options.length) assert.equal(r.status, 'callback');
});

test('A4-3: P3 → slots within 7 days', async () => {
  const db = await freshDb();
  const r = await findSlots(db, { priority: 'P3', appointmentType: 'new_consultation' });
  assert.equal(r.status, 'proposed');
  assert.equal(r.options.length, 3);
  const limit = Date.parse(`${SATURDAY}T06:30:00Z`) + 7 * 864e5;   // 10:00 Tehran + 7 days
  for (const o of r.options) assert.ok(Date.parse(o.start) < limit, 'slot within 7 days');
});

test('A4-3b: P3 with the next 7 days full → waitlist', async () => {
  const db = await freshDb();
  await db.query(`
    INSERT INTO appointments (slot_id, patient_id, type, status, created_by)
    SELECT fs.id, (SELECT id FROM patients LIMIT 1), 'follow_up', 'confirmed', 'staff'
    FROM free_slots fs WHERE fs.role = 'surgeon' AND fs.starts_at < now() + interval '7 days'`);
  const r = await findSlots(db, { priority: 'P3', appointmentType: 'new_consultation' });
  assert.equal(r.status, 'waitlist');
});

test('P3 never gets an urgent slot before it is released', async () => {
  const db = await freshDb(SATURDAY, '09:00');
  const r = await findSlots(db, { priority: 'P3', appointmentType: 'follow_up', limit: 200 });
  for (const o of r.options) {
    if (o.kind === 'urgent') {
      const rel = (await db.query('SELECT release_at <= now() AS released FROM slots WHERE id = $1', [o.slot_id])).rows[0];
      assert.ok(rel.released, 'urgent slot offered only after release');
    }
  }
});

test('Slot length and provider match the appointment type', async () => {
  const db = await freshDb();
  const r = await findSlots(db, { priority: 'P4', appointmentType: 'physio_session' });
  assert.ok(r.options.length > 0);
  for (const o of r.options) { assert.equal(o.provider, 'N. Bahrami'); assert.ok(o.minutes >= 45); }
});

test('Post-op check prefers the patient’s own surgeon', async () => {
  const db = await freshDb();
  const shirin = await patient(db, '+989999990119');     // rotator cuff, Dr. L. Sadeghi
  const r = await findSlots(db, { priority: 'P3', appointmentType: 'post_op_check', patientId: shirin });
  assert.equal(r.options[0].provider, 'Dr. L. Sadeghi');
});

test('A4-4: two bookings for the same slot at once → only one succeeds', async () => {
  const db = await freshDb();
  const [slot] = (await findSlots(db, { priority: 'P4', appointmentType: 'follow_up' })).options;
  const a = await patient(db, '+989999990101');
  const b = await patient(db, '+989999990102');
  const results = await Promise.all([
    bookSlot(db, { slotId: slot.slot_id, patientId: a, appointmentType: 'follow_up' }),
    bookSlot(db, { slotId: slot.slot_id, patientId: b, appointmentType: 'follow_up' }),
  ]);
  assert.equal(results.filter(r => r.ok).length, 1);
  assert.equal(results.find(r => !r.ok).error, 'slot_taken');
});

test('Agent booking is proposed; staff booking is confirmed; auto-confirm P4 when switched on', async () => {
  const db = await freshDb();
  const opts = (await findSlots(db, { priority: 'P4', appointmentType: 'follow_up' })).options;
  const p = await patient(db, '+989999990101');
  const staff = (await db.query(`SELECT id FROM staff WHERE name = 'S. Javadi'`)).rows[0].id;
  assert.equal((await bookSlot(db, { slotId: opts[0].slot_id, patientId: p, appointmentType: 'follow_up', priority: 'P4' })).status, 'proposed');
  assert.equal((await bookSlot(db, { slotId: opts[1].slot_id, patientId: p, appointmentType: 'follow_up', createdBy: 'staff', staffId: staff })).status, 'confirmed');
  await db.query(`UPDATE agent_settings SET options = '{"auto_confirm_p4": true}' WHERE agent = 'a4'`);
  assert.equal((await bookSlot(db, { slotId: opts[2].slot_id, patientId: p, appointmentType: 'follow_up', priority: 'P4' })).status, 'confirmed');
});

test('Agent move keeps the old booking until staff confirm; a taken slot changes nothing', async () => {
  const db = await freshDb();
  const opts = (await findSlots(db, { priority: 'P4', appointmentType: 'follow_up', limit: 5 })).options;
  const p = await patient(db, '+989999990101');
  const staff = (await db.query(`SELECT id FROM staff WHERE name = 'S. Javadi'`)).rows[0].id;
  const first = await bookSlot(db, { slotId: opts[0].slot_id, patientId: p, appointmentType: 'follow_up' });
  const other = await bookSlot(db, { slotId: opts[2].slot_id, patientId: await patient(db, '+989999990102'), appointmentType: 'follow_up' });
  assert.ok(other.ok);
  const fail = await reschedule(db, { appointmentId: first.appointment_id, newSlotId: opts[2].slot_id, patientId: p });
  assert.equal(fail.error, 'slot_taken');
  const still = (await db.query('SELECT status FROM appointments WHERE id = $1', [first.appointment_id])).rows[0];
  assert.equal(still.status, 'proposed', 'old booking kept when the move fails');

  const moved = await reschedule(db, { appointmentId: first.appointment_id, newSlotId: opts[1].slot_id, patientId: p });
  assert.ok(moved.ok);
  assert.equal(moved.status, 'proposed');
  const oldRow = async () => (await db.query('SELECT status FROM appointments WHERE id = $1', [first.appointment_id])).rows[0].status;
  assert.equal(await oldRow(), 'proposed', 'old appointment stays until staff confirm the new one');
  assert.equal((await reschedule(db, { appointmentId: first.appointment_id, newSlotId: opts[3].slot_id, patientId: p })).error, 'move_pending');

  assert.ok((await confirmAppointment(db, { appointmentId: moved.appointment_id, staffId: staff })).ok);
  assert.equal(await oldRow(), 'cancelled', 'confirming the move cancels the old appointment');
});

test('Staff move is confirmed and cancels the old appointment at once', async () => {
  const db = await freshDb();
  const opts = (await findSlots(db, { priority: 'P4', appointmentType: 'follow_up' })).options;
  const p = await patient(db, '+989999990101');
  const staff = (await db.query(`SELECT id FROM staff WHERE name = 'S. Javadi'`)).rows[0].id;
  const first = await bookSlot(db, { slotId: opts[0].slot_id, patientId: p, appointmentType: 'follow_up' });
  const moved = await reschedule(db, { appointmentId: first.appointment_id, newSlotId: opts[1].slot_id, createdBy: 'staff', staffId: staff });
  assert.equal(moved.status, 'confirmed');
  assert.equal((await db.query('SELECT status FROM appointments WHERE id = $1', [first.appointment_id])).rows[0].status, 'cancelled');
});

test('An agent cannot move someone else’s appointment', async () => {
  const db = await freshDb();
  const opts = (await findSlots(db, { priority: 'P4', appointmentType: 'follow_up' })).options;
  const mine = await patient(db, '+989999990101');
  const stranger = await patient(db, '+989999990102');
  const first = await bookSlot(db, { slotId: opts[0].slot_id, patientId: mine, appointmentType: 'follow_up' });
  assert.equal((await reschedule(db, { appointmentId: first.appointment_id, newSlotId: opts[1].slot_id, patientId: stranger })).error, 'not_your_appointment');
  assert.equal((await reschedule(db, { appointmentId: first.appointment_id, newSlotId: opts[1].slot_id })).error, 'not_your_appointment');
});

test('Agents follow priority rules: no P1 booking, urgent slots held for P2', async () => {
  const db = await freshDb(SATURDAY, '09:00');
  const p = await patient(db, '+989999990101');
  const urgent = (await db.query(`SELECT id FROM slots WHERE kind = 'urgent' AND release_at > now() AND starts_at > now() LIMIT 1`)).rows[0];
  assert.ok(urgent, 'seed has a held urgent slot');
  const normal = (await findSlots(db, { priority: 'P4', appointmentType: 'follow_up' })).options[0];
  assert.equal((await bookSlot(db, { slotId: normal.slot_id, patientId: p, appointmentType: 'follow_up', priority: 'P1' })).error, 'p1_no_booking');
  assert.equal((await bookSlot(db, { slotId: urgent.id, patientId: p, appointmentType: 'urgent_review', priority: 'P3' })).error, 'urgent_slot_held');
  assert.equal((await bookSlot(db, { slotId: urgent.id, patientId: p, appointmentType: 'urgent_review' })).error, 'urgent_slot_held');
  assert.ok((await bookSlot(db, { slotId: urgent.id, patientId: p, appointmentType: 'urgent_review', priority: 'P2' })).ok);
});

test('Call-back "no answer": three tries, new due time each time, then unreachable and still in the queue', async () => {
  const db = await freshDb();
  const req = (await db.query(`SELECT r.id, r.patient_id FROM requests r JOIN patients p ON p.id = r.patient_id WHERE p.phone = '+989999990107'`)).rows[0];
  const cb = await createCallback(db, { phone: '+989999990107', reason: 'test', priority: 'P2', requestId: req.id, patientId: req.patient_id });
  const t1 = await callbackNoAnswer(db, { callbackId: cb.callback_id });
  assert.equal(t1.attempts, 1); assert.equal(t1.unreachable, false);
  assert.equal((await db.query('SELECT status FROM callbacks WHERE id = $1', [cb.callback_id])).rows[0].status, 'open');
  const due = (await db.query(`SELECT due_at > now() AND due_at <= now() + interval '30 minutes' AS ok FROM callbacks WHERE id = $1`, [cb.callback_id])).rows[0];
  assert.ok(due.ok, 'P2 retry in 30 minutes');
  await callbackNoAnswer(db, { callbackId: cb.callback_id });
  const t3 = await callbackNoAnswer(db, { callbackId: cb.callback_id });
  assert.equal(t3.unreachable, true);
  assert.equal((await db.query('SELECT status FROM callbacks WHERE id = $1', [cb.callback_id])).rows[0].status, 'no_answer');
  const q = (await db.query('SELECT unreachable_at FROM queue WHERE id = $1', [req.id])).rows[0];
  assert.ok(q && q.unreachable_at, 'request stays in the queue, marked unreachable');
  assert.equal((await callbackNoAnswer(db, { callbackId: cb.callback_id })).ok, false);
});

test('Overdue: P1 after 5 minutes, P2 after 1 hour, even when taken; an outcome clears it', async () => {
  const db = await freshDb();
  const req = (await db.query(`SELECT r.id, r.patient_id FROM requests r JOIN patients p ON p.id = r.patient_id WHERE p.phone = '+989999990107'`)).rows[0];
  const overdue = async () => (await db.query('SELECT overdue FROM queue WHERE id = $1', [req.id])).rows[0].overdue;
  assert.equal(await overdue(), false, 'seed request is 39 minutes old');
  await db.query(`UPDATE requests SET created_at = now() - interval '2 hours', status = 'in_progress', assigned_to = (SELECT id FROM staff WHERE name = 'S. Javadi') WHERE id = $1`, [req.id]);
  assert.equal(await overdue(), true, 'taken but no outcome → still overdue');
  await db.query(`UPDATE requests SET priority = 'P1', original_priority = 'P2', priority_changed_by = assigned_to, priority_change_reason = 'test', priority_changed_at = now(), created_at = now() - interval '6 minutes' WHERE id = $1`, [req.id]);
  assert.equal(await overdue(), true, 'P1 overdue after 5 minutes');
  await db.query(`UPDATE requests SET created_at = now() - interval '4 minutes' WHERE id = $1`, [req.id]);
  assert.equal(await overdue(), false);
  await db.query(`UPDATE requests SET priority = 'P2', created_at = now() - interval '2 hours' WHERE id = $1`, [req.id]);
  const slot = (await findSlots(db, { priority: 'P2', appointmentType: 'urgent_review' })).options[0];
  await bookSlot(db, { slotId: slot.slot_id, patientId: req.patient_id, appointmentType: 'urgent_review', requestId: req.id, priority: 'P2' });
  assert.equal(await overdue(), false, 'a proposed appointment is an outcome');
});

test('Only booking-type requests get slot offers; a reschedule offers times for the existing appointment', async () => {
  assert.equal(offersSlots({ priority: 'P4', type: 'question' }), false);
  assert.equal(offersSlots({ priority: 'P4', type: 'cancel' }), false);
  assert.equal(offersSlots({ priority: 'P3', type: 'complaint' }), false);
  assert.equal(offersSlots({ priority: 'P1', type: 'urgent' }), false);
  assert.equal(offersSlots({ priority: 'P3', type: 'new_appointment' }), true);
  assert.equal(offersSlots({ priority: 'P2', type: 'other' }), true);

  const db = await freshDb();
  const q = (await db.query(`SELECT r.id FROM requests r WHERE r.type IN ('question','complaint') AND r.status <> 'done' LIMIT 1`)).rows[0];
  assert.equal((await proposeForRequest(db, q.id)).status, 'none');

  const kian = (await db.query(`SELECT r.id FROM requests r JOIN patients p ON p.id = r.patient_id WHERE p.phone = '+989999990118'`)).rows[0];
  const r = await proposeForRequest(db, kian.id);
  assert.ok(r.moving, 'Kian already has an appointment to move');
  assert.equal(r.appointment_type, r.moving.type);
});

test('P2 call-back is due within 1 hour', async () => {
  const db = await freshDb();
  const r = await createCallback(db, { phone: '+989999990107', reason: 'test', priority: 'P2' });
  const due = (await db.query(`SELECT due_at - now() <= interval '1 hour' AS ok FROM callbacks WHERE id = $1`, [r.callback_id])).rows[0];
  assert.ok(due.ok);
});

test('Seed P2 request (Parisa, fever after ACL) → urgent review, her surgeon first', async () => {
  const db = await freshDb();
  const req = (await db.query(`SELECT r.id FROM requests r JOIN patients p ON p.id = r.patient_id WHERE p.phone = '+989999990107'`)).rows[0];
  const r = await proposeForRequest(db, req.id);
  assert.equal(r.appointment_type, 'urgent_review');
  assert.equal(r.status, 'proposed');
  assert.equal(r.options[0].provider, 'Dr. A. Rahimi');
});
