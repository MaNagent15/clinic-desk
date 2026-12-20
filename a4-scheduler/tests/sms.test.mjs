// Stage 1 of the SMS module on PGlite: booking text, one message per event, failure and retry, private link, history.
// Run: cd panel && npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { dirname, join } from 'path';
import { createRequire } from 'module';
import { findSlots, bookSlot, confirmAppointment, cancelAppointment, closeAppointment, expireAppointment, reschedule } from '../../panel/lib/scheduler.js';
import { sendBookingSms, retrySms } from '../../panel/lib/sms.js';
import { linkView, patientConfirm, patientCancel } from '../../panel/lib/appt-links.js';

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

test('Staff booking sends one text with the doctor, date and time from the database, plus a private link', async () => {
  clean();
  const c = await setup();
  const r = await staffBook(c.db, c);
  const sms = await smsRows(c.db, r.appointment_id);
  assert.equal(sms.length, 1);
  assert.equal(sms[0].status, 'sent');
  assert.equal(sms[0].kind, 'booking');
  assert.equal(sms[0].to_phone, '+989999990101');
  const { rows: [a] } = await c.db.query(
    `SELECT sl.starts_at, coalesce(st.name_fa, st.name) AS doctor FROM appointments a JOIN slots sl ON sl.id = a.slot_id JOIN staff st ON st.id = sl.provider_id WHERE a.id = $1`, [r.appointment_id]);
  assert.ok(sms[0].body.includes(a.doctor));
  const time = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { timeZone: 'Asia/Tehran', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(a.starts_at));
  assert.ok(sms[0].body.includes(time));
  const { rows: [l] } = await c.db.query('SELECT token, expires_at FROM appointment_links WHERE appointment_id = $1', [r.appointment_id]);
  assert.equal(l.token.length, 32);
  assert.ok(sms[0].body.includes('/appt/' + l.token));
  assert.equal(new Date(l.expires_at).getTime(), new Date(a.starts_at).getTime());
});

test('An agent proposal sends nothing; staff confirmation sends one; confirming twice or sending twice adds none', async () => {
  clean();
  const c = await setup();
  const r = await bookSlot(c.db, { slotId: c.opts[0].slot_id, patientId: c.patientId, appointmentType: 'follow_up', priority: 'P4' });
  assert.equal(r.status, 'proposed');
  assert.equal((await smsRows(c.db, r.appointment_id)).length, 0);
  assert.equal((await sendBookingSms(c.db, r.appointment_id)).skipped, 'not_confirmed_or_past');
  assert.equal((await confirmAppointment(c.db, { appointmentId: r.appointment_id, staffId: c.staff })).ok, true);
  assert.equal((await confirmAppointment(c.db, { appointmentId: r.appointment_id, staffId: c.staff })).ok, false);
  await Promise.all([sendBookingSms(c.db, r.appointment_id), sendBookingSms(c.db, r.appointment_id)]);
  assert.equal((await smsRows(c.db, r.appointment_id)).length, 1);
});

test('Gateway error is logged, the booking stands, retry works and a sent message cannot be sent again', async () => {
  const c = await setup();
  process.env.SMS_GATEWAY = 'demo-fail';
  const r = await staffBook(c.db, c);
  assert.equal(r.ok, true);
  assert.equal((await c.db.query('SELECT status FROM appointments WHERE id = $1', [r.appointment_id])).rows[0].status, 'confirmed');
  let [sms] = await smsRows(c.db, r.appointment_id);
  assert.equal(sms.status, 'failed');
  assert.equal(sms.error, 'gateway_unreachable');
  assert.equal(sms.attempts, 1);
  clean();
  assert.equal((await retrySms(c.db, sms.id)).ok, true);
  [sms] = await smsRows(c.db, r.appointment_id);
  assert.equal(sms.status, 'sent');
  assert.equal(sms.attempts, 2);
  assert.equal((await c.db.query('SELECT count(*)::int AS n FROM sms_attempts WHERE sms_id = $1', [sms.id])).rows[0].n, 2);
  assert.equal((await retrySms(c.db, sms.id)).error, 'not_sendable');
});

test('Retries stop after 5 tries', async () => {
  const c = await setup();
  process.env.SMS_GATEWAY = 'demo-fail';
  const r = await staffBook(c.db, c);
  const [sms] = await smsRows(c.db, r.appointment_id);
  for (let i = 0; i < 6; i++) await retrySms(c.db, sms.id).catch(() => {});
  const [after] = await smsRows(c.db, r.appointment_id);
  assert.equal(after.attempts, 5);
  clean();
});

test('A patient without a phone number is logged as skipped, nothing is sent, the booking stands', async () => {
  clean();
  const c = await setup();
  const { rows: [p] } = await c.db.query(`INSERT INTO patients (first_name, last_name) VALUES ('بدون', 'تلفن') RETURNING id`);
  const r = await staffBook(c.db, { ...c, patientId: p.id });
  assert.equal(r.status, 'confirmed');
  const [sms] = await smsRows(c.db, r.appointment_id);
  assert.equal(sms.status, 'skipped');
  assert.equal(sms.error, 'no_phone');
});

test('Link: opening it changes nothing; confirm works once; repeated clicks are harmless', async () => {
  clean();
  const c = await setup();
  const r = await staffBook(c.db, c);
  const { token } = (await c.db.query('SELECT token FROM appointment_links WHERE appointment_id = $1', [r.appointment_id])).rows[0];
  const v = await linkView(c.db, token);
  assert.equal(v.status, 'confirmed');
  assert.equal(v.patient_confirmed_at, null);
  assert.equal(await patientConfirm(c.db, token), 'confirmed');
  assert.equal(await patientConfirm(c.db, token), 'already');
  assert.equal((await linkView(c.db, token)).status, 'confirmed');
  assert.equal(await linkView(c.db, 'x'.repeat(32)), null);
  assert.equal(await linkView(c.db, 'bad token!'), null);
});

test('Link: cancel frees the time once; a second click or a confirm after cancel changes nothing', async () => {
  clean();
  const c = await setup();
  const r = await staffBook(c.db, c);
  const { token } = (await c.db.query('SELECT token FROM appointment_links WHERE appointment_id = $1', [r.appointment_id])).rows[0];
  const results = await Promise.all([patientCancel(c.db, token), patientCancel(c.db, token)]);
  assert.deepEqual(results.sort(), ['already', 'cancelled']);
  assert.equal(await patientConfirm(c.db, token), 'unavailable');
  assert.equal((await c.db.query('SELECT status FROM appointments WHERE id = $1', [r.appointment_id])).rows[0].status, 'cancelled');
  // the time is free again
  const again = await staffBook(c.db, c);
  assert.equal(again.ok, true);
});

test('Link: after the visit time the patient can neither confirm nor cancel', async () => {
  clean();
  const c = await setup();
  const r = await staffBook(c.db, c);
  const { token } = (await c.db.query('SELECT token FROM appointment_links WHERE appointment_id = $1', [r.appointment_id])).rows[0];
  await setClock(c.db.pg, '2026-12-20', '10:00');
  assert.equal(await patientCancel(c.db, token), 'unavailable');
  assert.equal(await patientConfirm(c.db, token), 'unavailable');
});

test('History records every change with who did it; done and no-show only after the visit time; expiry frees the slot', async () => {
  clean();
  const c = await setup();
  const p = await bookSlot(c.db, { slotId: c.opts[0].slot_id, patientId: c.patientId, appointmentType: 'follow_up', priority: 'P4' });
  await confirmAppointment(c.db, { appointmentId: p.appointment_id, staffId: c.staff });
  const s = await staffBook(c.db, c, 1);
  const { token } = (await c.db.query('SELECT token FROM appointment_links WHERE appointment_id = $1', [s.appointment_id])).rows[0];
  await patientConfirm(c.db, token);
  const hist = (await c.db.query('SELECT from_status, to_status, actor FROM appointment_history WHERE appointment_id = $1 ORDER BY seq', [p.appointment_id])).rows;
  assert.deepEqual(hist.map(h => `${h.from_status}>${h.to_status}:${h.actor}`), ['null>proposed:agent', 'proposed>confirmed:staff']);
  const sh = (await c.db.query('SELECT actor, note FROM appointment_history WHERE appointment_id = $1 ORDER BY seq', [s.appointment_id])).rows;
  assert.equal(sh.at(-1).actor, 'patient');
  assert.equal((await closeAppointment(c.db, { appointmentId: s.appointment_id, outcome: 'done', staffId: c.staff })).ok, false);
  await setClock(c.db.pg, '2026-12-20', '10:00');
  assert.equal((await closeAppointment(c.db, { appointmentId: s.appointment_id, outcome: 'no_show', staffId: c.staff })).ok, true);
  assert.equal((await closeAppointment(c.db, { appointmentId: s.appointment_id, outcome: 'done', staffId: c.staff })).ok, false);
  // expiry of a proposal frees its slot
  await setClock(c.db.pg, '2026-12-12', '10:00');
  const q = await bookSlot(c.db, { slotId: c.opts[2].slot_id, patientId: c.patientId, appointmentType: 'follow_up', priority: 'P4' });
  assert.equal((await expireAppointment(c.db, { appointmentId: q.appointment_id })).ok, true);
  assert.equal((await expireAppointment(c.db, { appointmentId: q.appointment_id })).ok, false);
  assert.equal((await staffBook(c.db, c, 2)).ok, true);
});

test('Staff move sends one text for the new time and none for the old', async () => {
  clean();
  const c = await setup();
  const a = await staffBook(c.db, c, 0);
  const m = await reschedule(c.db, { appointmentId: a.appointment_id, newSlotId: c.opts[1].slot_id, createdBy: 'staff', staffId: c.staff });
  assert.equal(m.ok, true);
  assert.equal((await smsRows(c.db, a.appointment_id)).length, 1);
  assert.equal((await smsRows(c.db, m.appointment_id)).length, 1);
  assert.equal((await c.db.query('SELECT status FROM appointments WHERE id = $1', [a.appointment_id])).rows[0].status, 'cancelled');
});

test('Staff cancel is recorded in the history', async () => {
  clean();
  const c = await setup();
  const a = await staffBook(c.db, c);
  await cancelAppointment(c.db, { appointmentId: a.appointment_id, staffId: c.staff, note: 'test' });
  const h = (await c.db.query('SELECT from_status, to_status, actor FROM appointment_history WHERE appointment_id = $1 ORDER BY seq', [a.appointment_id])).rows;
  assert.equal(`${h.at(-1).from_status}>${h.at(-1).to_status}:${h.at(-1).actor}`, 'confirmed>cancelled:staff');
});
