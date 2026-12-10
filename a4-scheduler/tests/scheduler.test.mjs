// A4 scheduler tests (docs/test-scenarios.md, A4) on PGlite: in-memory Postgres with the real schema and seed.
// The clock is fixed by replacing now(), so results do not depend on the day the tests run.
// Run: cd panel && npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { dirname, join } from 'path';
import { createRequire } from 'module';
import { findSlots, bookSlot, reschedule, createCallback, proposeForRequest } from '../../panel/lib/scheduler.js';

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

test('Reschedule moves the booking and frees the old slot; a taken slot changes nothing', async () => {
  const db = await freshDb();
  const opts = (await findSlots(db, { priority: 'P4', appointmentType: 'follow_up' })).options;
  const p = await patient(db, '+989999990101');
  const first = await bookSlot(db, { slotId: opts[0].slot_id, patientId: p, appointmentType: 'follow_up' });
  const other = await bookSlot(db, { slotId: opts[2].slot_id, patientId: await patient(db, '+989999990102'), appointmentType: 'follow_up' });
  assert.ok(other.ok);
  const fail = await reschedule(db, { appointmentId: first.appointment_id, newSlotId: opts[2].slot_id });
  assert.equal(fail.error, 'slot_taken');
  const still = (await db.query('SELECT status FROM appointments WHERE id = $1', [first.appointment_id])).rows[0];
  assert.equal(still.status, 'proposed', 'old booking kept when the move fails');
  const ok = await reschedule(db, { appointmentId: first.appointment_id, newSlotId: opts[1].slot_id });
  assert.ok(ok.ok);
  const old = (await db.query('SELECT status FROM appointments WHERE id = $1', [first.appointment_id])).rows[0];
  assert.equal(old.status, 'cancelled');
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
