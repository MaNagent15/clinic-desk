import { db } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { retrySmsAction } from '@/lib/actions.js';
import { MAX_ATTEMPTS } from '@/lib/sms.js';
import { PageHead, Empty, fullName } from '../ui.js';
import { dateTime, faNum, SMS_STATUS_LABEL, SMS_KIND_LABEL, APPT_STATUS_LABEL, ACTOR_LABEL } from '@/lib/format.js';

export const dynamic = 'force-dynamic';

// Make the appointment link inside a message clickable (opens in a new tab). Only our own /appt/ links.
function withLinks(text) {
  return String(text).split(/(https?:\/\/\S+\/appt\/[A-Za-z0-9_-]+)/).map((part, i) =>
    i % 2 ? <a key={i} href={part} target="_blank" rel="noopener noreferrer" dir="ltr">{part}</a> : part);
}

export default async function SmsPage({ searchParams }) {
  await requireStaff();
  const { appt } = await searchParams;
  const one = /^[0-9a-f-]{36}$/.test(appt || '') ? appt : null;
  const [{ rows }, { rows: history }] = await Promise.all([
    db.query(`SELECT s.id, s.appointment_id, s.to_phone, s.kind, s.body, s.status, s.attempts, s.error, s.created_at, s.sent_at, s.provider, (s.seen_at IS NULL) AS unseen,
                     p.first_name, p.last_name
              FROM sms_log s LEFT JOIN patients p ON p.id = s.patient_id
              WHERE ($1::uuid IS NULL OR s.appointment_id = $1) ORDER BY s.created_at DESC LIMIT 100`, [one]),
    one ? db.query(`SELECT h.from_status, h.to_status, h.actor, h.note, h.at, coalesce(st.name_fa, st.name) AS who
                    FROM appointment_history h LEFT JOIN staff st ON st.id = h.staff_id WHERE h.appointment_id = $1 ORDER BY h.seq`, [one]) : { rows: [] },
  ]);
  // Opening the page counts as reading: the menu badge clears on the next page.
  await db.query(`UPDATE sms_log SET seen_at = now() WHERE seen_at IS NULL AND ($1::uuid IS NULL OR appointment_id = $1)`, [one]);
  return (
    <>
      <PageHead icon="mail" tone="teal" title="پیامک‌ها" sub={one ? 'سوابق پیامک و تغییر وضعیت این نوبت' : 'آخرین پیامک‌های ارسالی. در نسخه‌ی نمایشی پیامک واقعی فرستاده نمی‌شود و فقط اینجا ثبت می‌شود.'} />
      {one && <p><a className="btn" href="/sms">← همه‌ی پیامک‌ها</a></p>}
      {one && history.length > 0 && (
        <div className="card">
          <h2>تغییر وضعیت نوبت</h2>
          {history.map((h, i) => (
            <div key={i} className="small">
              {dateTime(h.at)} · {h.from_status ? APPT_STATUS_LABEL[h.from_status] + ' ← ' : ''}<b>{APPT_STATUS_LABEL[h.to_status]}</b> · {ACTOR_LABEL[h.actor]}{h.who ? ` (${h.who})` : ''}{h.note ? ` · ${h.note}` : ''}
            </div>
          ))}
        </div>
      )}
      {rows.length === 0 && <Empty image="empty-calendar">هنوز پیامکی ثبت نشده.</Empty>}
      {rows.map(s => (
        <div key={s.id} className="card stack">
          <div>
            {s.unseen && <span className="badge P1">جدید</span>} <b>{SMS_KIND_LABEL[s.kind]}</b> · <span className={'badge ' + (s.status === 'failed' ? 'P1' : s.status === 'sent' ? 'P4' : 'P3')}>{SMS_STATUS_LABEL[s.status]}</span>
            <span className="small muted"> · {fullName(s)} · <span dir="ltr">{s.to_phone || '—'}</span> · {dateTime(s.created_at)}{s.attempts > 0 ? ` · ${faNum(s.attempts)} تلاش` : ''}</span>
          </div>
          <div className="small" style={{ whiteSpace: 'pre-line' }}>{withLinks(s.body)}</div>
          {s.error && <div className="small alert">خطا: {s.error}</div>}
          <div>
            {s.status === 'failed' && s.attempts < MAX_ATTEMPTS && (
              <form className="inline" action={retrySmsAction.bind(null, s.id)}><button type="submit">تلاش دوباره</button></form>
            )}
            {s.appointment_id && !one && <a className="btn" href={`/sms?appt=${s.appointment_id}`}>سوابق این نوبت</a>}
          </div>
        </div>
      ))}
    </>
  );
}
