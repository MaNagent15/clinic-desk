import { db } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { closeAppt } from '@/lib/actions.js';
import { PageHead } from '../ui.js';
import { dateLong, time, tehranDay, faNum, APPT_TYPE_LABEL, APPT_STATUS_LABEL, SMS_STATUS_LABEL } from '@/lib/format.js';

export const dynamic = 'force-dynamic';

function shiftDay(day, n) {
  const d = new Date(day + 'T12:00:00Z');
  do { d.setUTCDate(d.getUTCDate() + Math.sign(n)); } while (d.getUTCDay() === 5);   // skip Friday
  return d.toISOString().slice(0, 10);
}

// What the patient did with the private link (or did not do yet).
function answer(r, past) {
  if (r.status === 'cancelled') return r.cancelled_by_patient ? ['لغو کرد', 'bad'] : ['—', ''];
  if (r.status === 'proposed') return ['منتظر تأیید کلینیک', ''];
  if (r.patient_confirmed_at) return ['تأیید کرد', 'ok'];
  return past ? ['جواب نداده', ''] : ['جواب نداده', 'wait'];
}

export default async function TodayPage({ searchParams }) {
  const me = await requireStaff();
  const sp = await searchParams;
  const today = tehranDay(new Date());
  const day = /^\d{4}-\d{2}-\d{2}$/.test(sp.day || '') ? sp.day : today;
  const back = `/today?day=${day}`;
  const isDoctor = ['surgeon', 'physio'].includes(me.role);     // a doctor sees only their own patients, no buttons
  const canAct = ['admin', 'front_desk'].includes(me.role);

  const { rows } = await db.query(`
    SELECT a.id, a.status, a.type, a.patient_confirmed_at, sl.starts_at, sl.provider_id,
           coalesce(pr.name_fa, pr.name) AS provider, p.first_name, p.last_name, p.phone, p.id AS patient_id,
           (SELECT status FROM sms_log WHERE appointment_id = a.id AND kind = 'reminder' ORDER BY created_at DESC LIMIT 1) AS reminder_sms,
           EXISTS (SELECT 1 FROM appointment_history h WHERE h.appointment_id = a.id AND h.to_status = 'cancelled' AND h.actor = 'patient') AS cancelled_by_patient
    FROM appointments a
    JOIN slots sl ON sl.id = a.slot_id
    JOIN staff pr ON pr.id = sl.provider_id
    JOIN patients p ON p.id = a.patient_id
    WHERE (sl.starts_at AT TIME ZONE 'Asia/Tehran')::date = $1::date
      AND a.status <> 'expired'
      AND ($2::uuid IS NULL OR sl.provider_id = $2)
    ORDER BY sl.starts_at, provider`, [day, isDoctor ? me.id : null]);

  const now = Date.now();
  const live = rows.filter(r => r.status !== 'cancelled');
  const stats = {
    total: live.length,
    yes: live.filter(r => r.patient_confirmed_at).length,
    none: live.filter(r => r.status === 'confirmed' && !r.patient_confirmed_at).length,
    cancelled: rows.filter(r => r.status === 'cancelled').length,
  };
  const open = live.filter(r => r.status === 'confirmed' && new Date(r.starts_at).getTime() <= now);   // visit time passed, nobody marked it
  const isFriday = new Date(day + 'T12:00:00Z').getUTCDay() === 5;

  return (
    <>
      <PageHead icon="calendarCheck" tone="blue" title="برنامه‌ی امروز" sub={isDoctor ? 'نوبت‌های شما برای این روز.' : 'چه کسی می‌آید، چه کسی جواب نداده، و کدام نوبت هنوز بسته نشده.'} />
      <p className="sub">{dateLong(day + 'T12:00:00Z')}{day === today ? ' · امروز' : ''}</p>
      <div className="days">
        <a className="btn" href={`/today?day=${shiftDay(day, 1)}`}>روز بعد ←</a>
        <a className="btn" href="/today">امروز</a>
        <a className="btn" href={`/today?day=${shiftDay(day, -1)}`}>→ روز قبل</a>
        {!isDoctor && <a className="btn" href={`/calendar?day=${day}`}>تقویم این روز</a>}
      </div>

      <div className="stats">
        <div className="stat s-blue"><b>{faNum(stats.total)}</b><span>نوبت</span></div>
        <div className="stat s-green"><b>{faNum(stats.yes)}</b><span>بیمار تأیید کرد</span></div>
        <div className="stat s-orange"><b>{faNum(stats.none)}</b><span>جواب نداده</span></div>
        <div className="stat s-red"><b>{faNum(stats.cancelled)}</b><span>لغو</span></div>
      </div>

      {open.length > 0 && (
        <div className="alert">
          {faNum(open.length)} نوبت وقتش گذشته و هنوز «آمد» یا «نیامد» ثبت نشده. {canAct ? 'لطفاً ببندید تا گزارش درست شود.' : ''}
        </div>
      )}
      {isFriday && <div className="card muted">جمعه کلینیک تعطیل است.</div>}
      {rows.length === 0 && !isFriday && <div className="card muted">برای این روز نوبتی ثبت نشده.</div>}

      {rows.length > 0 && (
        <div className="table-wrap">
          <table className="today">
            <thead>
              <tr><th>ساعت</th><th>بیمار</th>{!isDoctor && <th>پزشک</th>}<th>نوع</th><th>یادآوری پیامکی</th><th>پاسخ بیمار</th><th>وضعیت</th>{canAct && <th></th>}</tr>
            </thead>
            <tbody>
              {rows.map(r => {
                const past = new Date(r.starts_at).getTime() <= now;
                const [ans, tone] = answer(r, past);
                const needsClose = r.status === 'confirmed' && past;
                return (
                  <tr key={r.id} className={needsClose ? 'row-open' : r.status === 'cancelled' ? 'row-off' : ''}>
                    <td data-l="ساعت"><b>{time(r.starts_at)}</b></td>
                    <td data-l="بیمار"><a href={`/patients/${r.patient_id}`}>{r.first_name} {r.last_name}</a></td>
                    {!isDoctor && <td data-l="پزشک">{r.provider}</td>}
                    <td data-l="نوع">{APPT_TYPE_LABEL[r.type] || r.type}</td>
                    <td data-l="یادآوری">{r.reminder_sms ? SMS_STATUS_LABEL[r.reminder_sms] : (r.status === 'confirmed' ? 'نرفته' : '—')}</td>
                    <td data-l="پاسخ"><span className={'badge ans-' + (tone || 'none')}>{ans}</span>
                      {canAct && r.status === 'confirmed' && !r.patient_confirmed_at && r.phone && <> <a className="small" href={`tel:${r.phone}`}>تماس</a></>}
                    </td>
                    <td data-l="وضعیت">{APPT_STATUS_LABEL[r.status]}{needsClose && <b className="small"> · ببندید</b>}</td>
                    {canAct && (
                      <td className="acts">
                        {needsClose && (
                          <>
                            <form className="inline" action={closeAppt.bind(null, r.id, 'done', back)}><button className="primary" type="submit">آمد</button></form>
                            <form className="inline" action={closeAppt.bind(null, r.id, 'no_show', back)}><button type="submit">نیامد</button></form>
                          </>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
