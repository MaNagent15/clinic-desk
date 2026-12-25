// Visit report: what happened to the booked visits in a range of days (Tehran dates). One query for the rows,
// plain functions for the numbers, so the page, the CSV download and the tests all use the same figures.
//
// Words used (also shown on the page):
//   scheduled  = confirmed, done, no-show or cancelled visits (proposals and expired proposals are not counted)
//   held       = done + no-show (visits whose time passed and were marked)
//   attendance = done / held; no-show rate = no_show / held
//   cancel rate = cancelled / scheduled
//   patient confirmed = share of the visits that stood (not cancelled) where the patient pressed confirm on the link
//   unclosed   = confirmed visits whose time passed and nobody marked «آمد» or «نیامد»

export const RANGES = [7, 30, 90];
export const rangeOf = v => (RANGES.includes(Number(v)) ? Number(v) : 30);

// Rows for visits from (today - days + 1) to today, Tehran dates.
export async function visitRows(db, days) {
  const { rows } = await db.query(`
    SELECT to_char(sl.starts_at AT TIME ZONE 'Asia/Tehran', 'YYYY-MM-DD') AS day,
           to_char(sl.starts_at AT TIME ZONE 'Asia/Tehran', 'HH24:MI') AS hm,
           sl.starts_at, a.id, a.status, a.type, a.patient_confirmed_at IS NOT NULL AS patient_confirmed,
           coalesce(st.name_fa, st.name) AS doctor, p.first_name, p.last_name,
           (SELECT s.status FROM sms_log s WHERE s.dedupe_key = 'reminder:' || a.id::text) AS reminder_sms,
           EXISTS (SELECT 1 FROM sms_log s WHERE s.dedupe_key = 'reminder2:' || a.id::text) AS second_sms,
           EXISTS (SELECT 1 FROM callbacks c WHERE c.appointment_id = a.id) AS chased_by_call,
           EXISTS (SELECT 1 FROM appointment_history h WHERE h.appointment_id = a.id AND h.to_status = 'cancelled' AND h.actor = 'patient') AS cancelled_by_patient
    FROM appointments a
    JOIN slots sl ON sl.id = a.slot_id
    JOIN staff st ON st.id = sl.provider_id
    JOIN patients p ON p.id = a.patient_id
    WHERE a.status IN ('confirmed', 'done', 'no_show', 'cancelled')
      AND (sl.starts_at AT TIME ZONE 'Asia/Tehran')::date BETWEEN ((now() AT TIME ZONE 'Asia/Tehran')::date - ($1::int - 1)) AND (now() AT TIME ZONE 'Asia/Tehran')::date
    ORDER BY sl.starts_at, doctor`, [days]);
  return rows;
}

const pct = (a, b) => (b > 0 ? Math.round((a / b) * 100) : null);

export function summarize(rows, nowMs = Date.now()) {
  const n = { scheduled: rows.length, done: 0, no_show: 0, cancelled: 0, cancelled_by_patient: 0, confirmed_open: 0, unclosed: 0,
    stood: 0, patient_confirmed: 0, unanswered: 0, second_sms: 0, chased: 0 };
  for (const r of rows) {
    if (r.status === 'done') n.done++;
    if (r.status === 'no_show') n.no_show++;
    if (r.status === 'cancelled') { n.cancelled++; if (r.cancelled_by_patient) n.cancelled_by_patient++; continue; }
    n.stood++;
    if (r.patient_confirmed) n.patient_confirmed++;
    else if (r.status === 'confirmed') n.unanswered++;
    if (r.second_sms) n.second_sms++;
    if (r.chased_by_call) n.chased++;
    if (r.status === 'confirmed') { n.confirmed_open++; if (new Date(r.starts_at).getTime() <= nowMs) n.unclosed++; }
  }
  const held = n.done + n.no_show;
  return { ...n, held,
    attendance: pct(n.done, held), no_show_rate: pct(n.no_show, held),
    cancel_rate: pct(n.cancelled, n.scheduled), confirm_rate: pct(n.patient_confirmed, n.stood) };
}

// One summary per key (doctor name or day), in order of first appearance.
export function groupBy(rows, keyOf, nowMs) {
  const map = new Map();
  for (const r of rows) { const k = keyOf(r); (map.get(k) || map.set(k, []).get(k)).push(r); }
  return [...map].map(([key, list]) => ({ key, ...summarize(list, nowMs) }));
}

// ---- CSV (opens in Excel; one line per visit, no phone numbers) ----
const STATUS = { confirmed: 'تأییدشده', done: 'آمد', no_show: 'نیامد', cancelled: 'لغو' };
const SMS = { sent: 'ارسال شد', failed: 'ناموفق', queued: 'در صف', skipped: 'ارسال نشد' };

// A cell that starts with = + - @ could run as a formula in Excel: put an apostrophe in front.
const cell = v => {
  let s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

export function visitsCsv(rows, typeLabel = {}) {
  const head = ['تاریخ', 'ساعت', 'پزشک', 'بیمار', 'نوع ویزیت', 'وضعیت', 'پیامک یادآوری', 'پیامک دوم', 'پاسخ بیمار', 'تماس پیگیری ساخته شد'];
  const lines = rows.map(r => [
    r.day, r.hm, r.doctor, `${r.first_name || ''} ${r.last_name || ''}`.trim(), typeLabel[r.type] || r.type, STATUS[r.status] || r.status,
    r.reminder_sms ? SMS[r.reminder_sms] || r.reminder_sms : 'نرفته', r.second_sms ? 'رفت' : '',
    r.status === 'cancelled' ? (r.cancelled_by_patient ? 'لغو کرد' : '') : r.patient_confirmed ? 'تأیید کرد' : 'جواب نداده',
    r.chased_by_call ? 'بله' : '',
  ]);
  return '\uFEFF' + [head, ...lines].map(l => l.map(cell).join(',')).join('\r\n') + '\r\n';
}
