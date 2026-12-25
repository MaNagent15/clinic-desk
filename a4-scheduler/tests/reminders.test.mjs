// Stage 2 of the SMS module on PGlite: reminder before the visit (settings, clock, quiet hours, once only), expiry of old proposals.
// Run: cd panel && npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { dirname, join } from 'path';
import { createRequire } from 'module';
import { findSlots, bookSlot, confirmAppointment, cancelAppointment, closeAppointment, expireAppointment, reschedule } from '../../panel/lib/scheduler.js';
import { runReminderJob, reminderSettings } from '../../panel/lib/reminders.js';

const here = dirname(fileURLToPath(import.meta.url));
const { PGlite } = await import(pathToFileURL(createRequire(join(here, '..', '..', 'panel', 'package.json')).resolve('@electric-sql/pglite')).href);
const dbDir = join(here, '..', '..', 'database');

async function setClock(pg, day, time) {
  await pg.exec(`CREATE OR REPLACE FUNCTION public.now() RETURNS timestamptz LANGUAGE sql STABLE AS
    $$ SELECT (date '${day}' + time '${time}') AT TIME ZONE 'Asia/Tehran' $$;
    SET search_path = public, pg_catalog;`);
}
async function freshDb() {
  const pg = new PGlite();
  await setClock(pg, '2026-12-12', '10:00');
  for (const f of ['schema.sql', 'seed/01_setup.sql', 'seed/02_patients.sql', 'seed/03_slots.sql', 'seed/04_activity.sql']) {
    await pg.exec(readFileSync(join(dbDir, f), 'utf8'));
  }
  return {
    query: (sql, params) => pg.query(sql, params),
    tx: fn => pg.transaction(t => { const self = { query: (s, p) => t.query(s, p), tx: f => f(self) }; return fn(self); }),
    pg,
  };
}
const setup = async () => {
  const db = await freshDb();
  const opts = (await findSlots(db, { priority: 'P4', appointmentType: 'follow_up', limit: 5 })).options;
  const patientId = (await db.query(`SELECT id FROM patients WHERE phone = '+989999990101'`)).rows[0].id;
  const staff = (await db.query(`SELECT id FROM staff WHERE name = 'S. Javadi'`)).rows[0].id;
  return { db, opts, patientId, staff };
};
const staffBook = (db, { opts, patientId, staff }, i = 0) =>
  bookSlot(db, { slotId: opts[i].slot_id, patientId, appointmentType: 'follow_up', createdBy: 'staff', staffId: staff });
const smsRows = (db, id) => db.query(`SELECT * FROM sms_log WHERE appointment_id = $1`, [id]).then(r => r.rows);
const clean = () => { delete process.env.SMS_GATEWAY; };


const startOf = async (db, id) => (await db.query(
  `SELECT to_char(sl.starts_at AT TIME ZONE 'Asia/Tehran', 'YYYY-MM-DD') AS day, to_char((sl.starts_at AT TIME ZONE 'Asia/Tehran')::date - 1, 'YYYY-MM-DD') AS prev,
          to_char(sl.starts_at AT TIME ZONE 'Asia/Tehran', 'HH24:MI') AS hm, to_char((sl.starts_at AT TIME ZONE 'Asia/Tehran') - interval '1 hour', 'HH24:MI') AS hm_minus1
   FROM appointments a JOIN slots sl ON sl.id = a.slot_id WHERE a.id = $1`, [id])).rows[0];
const turnOn = (db, hours = 48) => db.query(`UPDATE agent_settings SET options = options || '{"reminders": true, "reminder_hours": ${hours}}'::jsonb WHERE agent = 'a4'`);
const reminders = (db, id) => db.query(`SELECT * FROM sms_log WHERE appointment_id = $1 AND kind = 'reminder'`, [id]).then(r => r.rows);
const confirmed = async c => { const r = await staffBook(c.db, c); return r.appointment_id; };

test('Reminders are off until switched on; the settings default to 24 hours', async () => {
  delete process.env.SMS_GATEWAY;
  const c = await setup();
  assert.deepEqual(await reminderSettings(c.db), { enabled: false, hours: 24, secondAfter: 4, callBefore: 3 });
  const id = await confirmed(c);
  const s = await startOf(c.db, id);
  await setClock(c.db.pg, s.prev, '12:00');
  const out = await runReminderJob(c.db);
  assert.equal(out.reminders, 'off');
  assert.equal((await reminders(c.db, id)).length, 0);
});

test('One reminder for a confirmed visit, with the doctor, time and private link; a second run adds none', async () => {
  delete process.env.SMS_GATEWAY;
  const c = await setup();
  const id = await confirmed(c);
  await turnOn(c.db);
  const s = await startOf(c.db, id);
  await setClock(c.db.pg, s.prev, '12:00');
  const out = await runReminderJob(c.db);
  assert.ok(out.sent >= 1);                 // the seed holds other confirmed visits in range too
  const rows = await reminders(c.db, id);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, 'sent');
  const { rows: [l] } = await c.db.query('SELECT token FROM appointment_links WHERE appointment_id = $1', [id]);
  assert.ok(rows[0].body.includes('/appt/' + l.token));
  assert.ok(rows[0].body.includes('یادآوری'));
  assert.equal((await runReminderJob(c.db)).sent, 0);
  await Promise.all([runReminderJob(c.db), runReminderJob(c.db)]);
  assert.equal((await reminders(c.db, id)).length, 1);
});

test('Nothing goes out at night (Tehran): the same visit gets its reminder the next morning', async () => {
  delete process.env.SMS_GATEWAY;
  const c = await setup();
  const id = await confirmed(c);
  await turnOn(c.db);
  const s = await startOf(c.db, id);
  await setClock(c.db.pg, s.prev, '22:30');
  assert.equal((await runReminderJob(c.db)).reminders, 'quiet_hours');
  assert.equal((await reminders(c.db, id)).length, 0);
  await setClock(c.db.pg, s.prev, '08:00');
  assert.ok((await runReminderJob(c.db)).sent >= 1);
  assert.equal((await reminders(c.db, id)).length, 1);
});

test('No reminder for a proposal, a cancelled visit, or one starting within 2 hours', async () => {
  delete process.env.SMS_GATEWAY;
  const c = await setup();
  await turnOn(c.db, 12);
  const proposed = (await bookSlot(c.db, { slotId: c.opts[0].slot_id, patientId: c.patientId, appointmentType: 'follow_up', priority: 'P4' })).appointment_id;
  const cancelled = await confirmed({ ...c, opts: c.opts.slice(1) });
  await cancelAppointment(c.db, { appointmentId: cancelled, staffId: c.staff, reason: 'test' });
  const soon = (await staffBook(c.db, c, 3)).appointment_id;
  // clock one hour before «soon»: it is inside 2 hours; the others are a proposal and a cancelled visit
  const t = await startOf(c.db, soon);
  await setClock(c.db.pg, t.day, t.hm_minus1 < '08:00' ? '12:00' : t.hm_minus1);
  await runReminderJob(c.db);
  for (const id of [proposed, cancelled, soon]) assert.equal((await reminders(c.db, id)).length, 0, id);
});

test('A proposal nobody confirmed expires after its time and frees the slot; a confirmed visit is left alone', async () => {
  delete process.env.SMS_GATEWAY;
  const c = await setup();
  const proposed = (await bookSlot(c.db, { slotId: c.opts[0].slot_id, patientId: c.patientId, appointmentType: 'follow_up', priority: 'P4' })).appointment_id;
  const keep = (await staffBook(c.db, c, 1)).appointment_id;
  const s = await startOf(c.db, keep);
  await setClock(c.db.pg, s.day, '23:59');                // after both visits (same or earlier day)
  await c.db.query(`UPDATE slots SET starts_at = now() - interval '1 hour' WHERE id = $1`, [c.opts[0].slot_id]);
  const out = await runReminderJob(c.db);
  assert.equal(out.expired, 1);
  assert.equal((await c.db.query('SELECT status FROM appointments WHERE id = $1', [proposed])).rows[0].status, 'expired');
  assert.equal((await c.db.query('SELECT status FROM appointments WHERE id = $1', [keep])).rows[0].status, 'confirmed');
  const h = (await c.db.query('SELECT actor, to_status FROM appointment_history WHERE appointment_id = $1 ORDER BY seq DESC LIMIT 1', [proposed])).rows[0];
  assert.deepEqual([h.actor, h.to_status], ['system', 'expired']);
});

// ---- unanswered visits: second text and a call-back task ----
const clockBefore = async (db, id, minutes) => {
  const r = (await db.query(
    `SELECT to_char((sl.starts_at - make_interval(mins => $2)) AT TIME ZONE 'Asia/Tehran', 'YYYY-MM-DD') AS d, to_char((sl.starts_at - make_interval(mins => $2)) AT TIME ZONE 'Asia/Tehran', 'HH24:MI') AS t
     FROM appointments a JOIN slots sl ON sl.id = a.slot_id WHERE a.id = $1`, [id, minutes])).rows[0];
  await setClock(db.pg, r.d, r.t);
};
const callbacksOf = (db, id) => db.query('SELECT * FROM callbacks WHERE appointment_id = $1', [id]).then(r => r.rows);

test('No answer 4 hours after the first text: one second text, and only one', async () => {
  delete process.env.SMS_GATEWAY;
  const c = await setup();
  const id = await confirmed(c);
  await turnOn(c.db);
  const s = await startOf(c.db, id);
  await setClock(c.db.pg, s.prev, '10:00');
  await runReminderJob(c.db);
  assert.equal((await reminders(c.db, id)).length, 1);
  await setClock(c.db.pg, s.prev, '12:00');                     // only 2 hours later: too early
  await runReminderJob(c.db);
  assert.equal((await reminders(c.db, id)).length, 1);
  await setClock(c.db.pg, s.prev, '14:30');                     // 4.5 hours later
  const out = await runReminderJob(c.db);
  assert.ok(out.second >= 1);
  const rows = await reminders(c.db, id);
  assert.equal(rows.length, 2);
  assert.ok(rows.some(r => r.dedupe_key === 'reminder2:' + id && r.body.includes('هنوز تأیید نشده')));
  await runReminderJob(c.db);
  assert.equal((await reminders(c.db, id)).length, 2);
});

test('A patient who confirmed gets no second text and no call-back task', async () => {
  delete process.env.SMS_GATEWAY;
  const c = await setup();
  const id = await confirmed(c);
  await turnOn(c.db);
  const s = await startOf(c.db, id);
  await setClock(c.db.pg, s.prev, '10:00');
  await runReminderJob(c.db);
  await c.db.query('UPDATE appointments SET patient_confirmed_at = now() WHERE id = $1', [id]);
  await setClock(c.db.pg, s.prev, '15:00');
  await runReminderJob(c.db);
  assert.equal((await reminders(c.db, id)).length, 1);
  await clockBefore(c.db, id, 150);
  await runReminderJob(c.db);
  assert.equal((await callbacksOf(c.db, id)).length, 0);
});

test('Still no answer 3 hours before the visit: one call-back task, with the urgency of the request; closes when the patient answers', async () => {
  delete process.env.SMS_GATEWAY;
  const c = await setup();
  const id = await confirmed(c);
  const { rows: [rq] } = await c.db.query(`SELECT id, priority FROM requests WHERE patient_id = $1 LIMIT 1`, [c.patientId]);
  await c.db.query('UPDATE appointments SET request_id = $2 WHERE id = $1', [id, rq.id]);
  await turnOn(c.db);
  const s = await startOf(c.db, id);
  await setClock(c.db.pg, s.prev, '10:00');
  await runReminderJob(c.db);
  await clockBefore(c.db, id, 240);                             // 4 hours before: not yet
  await runReminderJob(c.db);
  assert.equal((await callbacksOf(c.db, id)).length, 0);
  await clockBefore(c.db, id, 150);                             // 2.5 hours before
  const out = await runReminderJob(c.db);
  assert.ok(out.callbacks >= 1);
  const cb = await callbacksOf(c.db, id);
  assert.equal(cb.length, 1);
  assert.equal(cb[0].status, 'open');
  assert.equal(cb[0].priority, rq.priority);
  assert.equal(cb[0].request_id, rq.id);
  await runReminderJob(c.db);
  assert.equal((await callbacksOf(c.db, id)).length, 1);
  await c.db.query('UPDATE appointments SET patient_confirmed_at = now() WHERE id = $1', [id]);
  const out2 = await runReminderJob(c.db);
  assert.ok(out2.closed >= 1);
  assert.equal((await callbacksOf(c.db, id))[0].status, 'done');
});

test('The settings can move the second text and the call-back time; reminders off means no task', async () => {
  delete process.env.SMS_GATEWAY;
  const c = await setup();
  await c.db.query(`UPDATE agent_settings SET options = options || '{"reminder_second_h": 6, "reminder_call_h": 2}'::jsonb WHERE agent = 'a4'`);
  const cfg = await reminderSettings(c.db);
  assert.equal(cfg.secondAfter, 6); assert.equal(cfg.callBefore, 2);
  const id = await confirmed(c);
  const s = await startOf(c.db, id);
  await setClock(c.db.pg, s.prev, '10:00');
  await clockBefore(c.db, id, 100);
  assert.equal((await runReminderJob(c.db)).reminders, 'off');
  assert.equal((await callbacksOf(c.db, id)).length, 0);
});
