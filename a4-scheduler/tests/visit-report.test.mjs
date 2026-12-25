// Visit report (step 3 of the daily schedule): the numbers, the CSV, and the query on PGlite.
// Run: cd panel && npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'fs';
import { fileURLToPath, pathToFileURL } from 'url';
import { dirname, join } from 'path';
import { createRequire } from 'module';
import { findSlots, bookSlot, closeAppointment } from '../../panel/lib/scheduler.js';
import { visitRows, summarize, groupBy, visitsCsv, rangeOf } from '../../panel/lib/visit-report.js';

const here = dirname(fileURLToPath(import.meta.url));
const { PGlite } = await import(pathToFileURL(createRequire(join(here, '..', '..', 'panel', 'package.json')).resolve('@electric-sql/pglite')).href);
const dbDir = join(here, '..', '..', 'database');

const mk = (status, extra = {}) => ({ day: '2026-12-20', hm: '09:00', starts_at: '2026-12-20T05:30:00Z', status, type: 'follow_up', patient_confirmed: false,
  doctor: 'دکتر الف', first_name: 'الف', last_name: 'ب', reminder_sms: 'sent', second_sms: false, chased_by_call: false, cancelled_by_patient: false, ...extra });

test('Numbers: attendance, no-show, cancel and patient-confirmed rates; unclosed visits are counted apart', () => {
  const now = new Date('2026-12-21T12:00:00Z').getTime();
  const rows = [
    mk('done', { patient_confirmed: true }), mk('done', { patient_confirmed: true }), mk('done'),
    mk('no_show', { second_sms: true, chased_by_call: true }),
    mk('cancelled', { cancelled_by_patient: true }), mk('cancelled'),
    mk('confirmed'),                                                    // time passed, nobody marked it
    mk('confirmed', { starts_at: '2026-12-25T05:30:00Z', patient_confirmed: true }),   // still to come
  ];
  const s = summarize(rows, now);
  assert.equal(s.scheduled, 8);
  assert.equal(s.held, 4);
  assert.equal(s.attendance, 75);          // 3 of 4
  assert.equal(s.no_show_rate, 25);
  assert.equal(s.cancel_rate, 25);         // 2 of 8
  assert.equal(s.cancelled_by_patient, 1);
  assert.equal(s.stood, 6);
  assert.equal(s.patient_confirmed, 3);
  assert.equal(s.confirm_rate, 50);
  assert.equal(s.unclosed, 1);
  assert.equal(s.unanswered, 1);
  assert.equal(s.second_sms, 1);
  assert.equal(s.chased, 1);
  assert.equal(summarize([], now).attendance, null);   // no division by zero
});

test('Grouping by doctor and by day keeps the order of appearance', () => {
  const rows = [mk('done', { doctor: 'الف' }), mk('no_show', { doctor: 'ب', day: '2026-12-21' }), mk('done', { doctor: 'الف', day: '2026-12-21' })];
  assert.deepEqual(groupBy(rows, r => r.doctor).map(g => [g.key, g.scheduled]), [['الف', 2], ['ب', 1]]);
  assert.deepEqual(groupBy(rows, r => r.day).map(g => [g.key, g.scheduled]), [['2026-12-20', 1], ['2026-12-21', 2]]);
});

test('CSV: Persian header, one line per visit, no phone, formulas and quotes made safe', () => {
  const csv = visitsCsv([mk('done', { patient_confirmed: true, first_name: '=SUM(A1)', last_name: 'گفت "سلام"' }), mk('cancelled', { cancelled_by_patient: true })], { follow_up: 'پیگیری' });
  assert.ok(csv.startsWith('\uFEFF'));
  const lines = csv.trim().split('\r\n');
  assert.equal(lines.length, 3);
  assert.ok(lines[0].startsWith('تاریخ,ساعت,پزشک,بیمار'));
  assert.ok(lines[1].includes("'=SUM(A1) گفت \"\"سلام\"\"") && lines[1].includes('آمد') && lines[1].includes('تأیید کرد'));
  assert.ok(lines[2].includes('لغو کرد'));
  assert.ok(!/phone|\+98/.test(csv));
});

test('Range is 7, 30 or 90 days; anything else means 30', () => {
  assert.deepEqual([7, 30, 90, 5, 'x', undefined].map(rangeOf), [7, 30, 90, 30, 30, 30]);
});

test('The query runs on the real tables and sees a visit marked done', async () => {
  const pg = new PGlite();
  await pg.exec(`CREATE OR REPLACE FUNCTION public.now() RETURNS timestamptz LANGUAGE sql STABLE AS $$ SELECT (date '2026-12-12' + time '10:00') AT TIME ZONE 'Asia/Tehran' $$; SET search_path = public, pg_catalog;`);
  for (const f of ['schema.sql', 'seed/01_setup.sql', 'seed/02_patients.sql', 'seed/03_slots.sql', 'seed/04_activity.sql']) await pg.exec(readFileSync(join(dbDir, f), 'utf8'));
  const db = { query: (s, p) => pg.query(s, p), tx: fn => pg.transaction(t => fn({ query: (s, p) => t.query(s, p) })) };
  const opts = (await findSlots(db, { priority: 'P4', appointmentType: 'follow_up', limit: 3 })).options;
  const patientId = (await db.query(`SELECT id FROM patients WHERE phone = '+989999990101'`)).rows[0].id;
  const staff = (await db.query(`SELECT id FROM staff WHERE name = 'S. Javadi'`)).rows[0].id;
  const id = (await bookSlot(db, { slotId: opts[0].slot_id, patientId, appointmentType: 'follow_up', createdBy: 'staff', staffId: staff })).appointment_id;
  // move the clock past the visit and the range check still holds for the day of the visit
  await db.query(`UPDATE slots SET starts_at = now() - interval '2 hours' WHERE id = $1`, [opts[0].slot_id]);
  assert.equal((await closeAppointment(db, { appointmentId: id, outcome: 'done', staffId: staff })).ok, true);
  const rows = await visitRows(db, 7);
  const mine = rows.find(r => r.id === id);
  assert.ok(mine, 'the visit is in the report');
  assert.equal(mine.status, 'done');
  assert.ok(summarize(rows).done >= 1);
  assert.ok(rows.every(r => ['confirmed', 'done', 'no_show', 'cancelled'].includes(r.status)));
});
