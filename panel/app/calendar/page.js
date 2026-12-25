import { db } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { confirmAppt, cancelAppt, closeAppt } from '@/lib/actions.js';
import CancelBox from '../CancelBox.js';
import { PageHead } from '../ui.js';
import { dateLong, time, tehranDay, faNum, APPT_TYPE_LABEL, APPT_STATUS_LABEL, SMS_STATUS_LABEL, ROLE_LABEL } from '@/lib/format.js';

export const dynamic = 'force-dynamic';

function shiftDay(day, n) {
  const d = new Date(day + 'T12:00:00Z');
  do { d.setUTCDate(d.getUTCDate() + Math.sign(n)); } while (d.getUTCDay() === 5);   // skip Friday
  return d.toISOString().slice(0, 10);
}

export default async function CalendarPage({ searchParams }) {
  await requireStaff();
  const sp = await searchParams;
  const error = sp.error;
  const today = tehranDay(new Date());
  const day = /^\d{4}-\d{2}-\d{2}$/.test(sp.day || '') ? sp.day : today;
  const back = `/calendar?day=${day}`;

  const [{ rows: providers }, { rows: slots }, { rows: [pending] }] = await Promise.all([
    db.query(`SELECT id, coalesce(name_fa, name) AS name, role, areas FROM staff WHERE role IN ('surgeon','physio') AND active ORDER BY role DESC, name`),
    db.query(`
      SELECT sl.id, sl.provider_id, sl.starts_at, sl.minutes, sl.kind, sl.release_at,
             a.id AS appt_id, a.type, a.status, a.created_by, a.request_id, a.patient_confirmed_at, p.first_name, p.last_name,
             (SELECT status FROM sms_log WHERE appointment_id = a.id ORDER BY created_at DESC LIMIT 1) AS sms_status
      FROM slots sl
      LEFT JOIN appointments a ON a.slot_id = sl.id AND a.status NOT IN ('cancelled', 'expired')
      LEFT JOIN patients p ON p.id = a.patient_id
      WHERE (sl.starts_at AT TIME ZONE 'Asia/Tehran')::date = $1::date
      ORDER BY sl.starts_at`, [day]),
    db.query(`SELECT count(*) AS n FROM appointments a JOIN slots s ON s.id = a.slot_id WHERE a.status = 'proposed' AND s.starts_at > now()`),
  ]);
  const isFriday = new Date(day + 'T12:00:00Z').getUTCDay() === 5;

  return (
    <>
      <PageHead icon="calendar" tone="blue" title="تقویم نوبت‌ها" />
      <p className="sub">{dateLong(day + 'T12:00:00Z')}{pending.n > 0 && <> · <b>{faNum(pending.n)}</b> نوبت پیشنهادی منتظر تأیید</>}</p>
      <div className="days">
        <a className="btn" href={`/calendar?day=${shiftDay(day, 1)}`}>روز بعد ←</a>
        <a className="btn" href="/calendar">امروز</a>
        <a className="btn" href={`/calendar?day=${shiftDay(day, -1)}`}>→ روز قبل</a>
      </div>
      {error === 'cancel_reason' && <div className="alert">برای لغو نوبت، دلیل را بنویسید.</div>}
      {isFriday && <div className="card muted">جمعه کلینیک تعطیل است.</div>}
      <div className="cal">
        {providers.map(pr => {
          const mine = slots.filter(s => s.provider_id === pr.id);
          return (
            <div key={pr.id} className="card">
              <h2>{pr.name} <span className="small muted">{ROLE_LABEL[pr.role]}</span></h2>
              {mine.length === 0 && <p className="muted small">وقتی تعریف نشده.</p>}
              {mine.map(s => (
                <div key={s.id} className={'slot ' + (s.appt_id ? s.status : 'free') + (s.kind === 'urgent' ? ' urgent' : '')}>
                  <span className="t">{time(s.starts_at)}</span>
                  {s.kind === 'urgent' && <span className="badge P2" title={'برای P2 تا ' + time(s.release_at)}>فوری</span>}
                  {s.appt_id ? (
                    <>
                      <span>
                        {s.request_id ? <a href={`/requests/${s.request_id}`}>{s.first_name} {s.last_name}</a> : <>{s.first_name} {s.last_name}</>}
                        <span className="small muted"> · {APPT_TYPE_LABEL[s.type]} · {APPT_STATUS_LABEL[s.status]}{s.created_by === 'agent' ? ' (دستیار)' : ''}{s.patient_confirmed_at ? ' · بیمار تأیید کرد' : ''}{s.sms_status ? ' · پیامک: ' + SMS_STATUS_LABEL[s.sms_status] : ''}</span>
                      </span>
                      {s.status === 'proposed' && (
                        <form className="inline" action={confirmAppt.bind(null, s.appt_id, back)}><button className="primary" type="submit">تأیید</button></form>
                      )}
                      {s.status === 'confirmed' && new Date(s.starts_at) <= new Date() && (
                        <>
                          <form className="inline" action={closeAppt.bind(null, s.appt_id, 'done', back)}><button className="primary" type="submit">انجام شد</button></form>
                          <form className="inline" action={closeAppt.bind(null, s.appt_id, 'no_show', back)}><button type="submit">نیامد</button></form>
                        </>
                      )}
                      {['proposed', 'confirmed'].includes(s.status) && new Date(s.starts_at) > new Date() && (
                        <CancelBox action={cancelAppt.bind(null, s.appt_id, back)} />
                      )}
                    </>
                  ) : <span className="small">خالی · {faNum(s.minutes)} دقیقه</span>}
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </>
  );
}
