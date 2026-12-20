import { db } from '@/lib/db.js';
import { linkView } from '@/lib/appt-links.js';
import { dateLong, time, APPT_TYPE_LABEL } from '@/lib/format.js';
import { confirmVisit, cancelVisit } from './actions.js';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'نوبت شما', robots: { index: false, follow: false }, referrer: 'no-referrer' };

const MSG = {
  confirmed: ['ok', 'حضور شما ثبت شد. منتظر دیدن شما هستیم.'],
  already: ['ok', 'حضور شما قبلاً ثبت شده بود.'],
  cancelled: ['ok', 'نوبت شما لغو شد. برای وقت جدید با کلینیک تماس بگیرید.'],
  already_cancelled: ['ok', 'این نوبت قبلاً لغو شده بود.'],
  unavailable: ['alert', 'این کار برای این نوبت ممکن نیست. با کلینیک تماس بگیرید.'],
  limited: ['alert', 'تعداد درخواست‌ها زیاد شد. کمی بعد دوباره امتحان کنید.'],
};
const STATE = {
  proposed: 'در انتظار تأیید کلینیک', confirmed: 'تأیید شده', cancelled: 'لغو شده', done: 'انجام شده', no_show: 'حضور نیافتید', expired: 'منقضی شده',
};

export default async function ApptPage({ params, searchParams }) {
  const { token } = await params;
  const { msg, ask } = await searchParams;
  const v = await linkView(db, token);
  if (!v) {
    return <main className="intake"><div className="card"><h1>کلینیک ارتوپدی سرو</h1><p className="alert">این لینک معتبر نیست. از کلینیک لینک تازه بخواهید.</p></div></main>;
  }
  const active = v.status === 'confirmed' && v.future;
  const m = MSG[msg];
  return (
    <main className="intake">
      <h1>نوبت شما{v.first_name ? `، ${v.first_name}` : ''}</h1>
      <p className="sub">کلینیک ارتوپدی سرو · این لینک شخصی است، آن را با کسی به اشتراک نگذارید.</p>
      {m && <div className={m[0]}>{m[1]}</div>}
      <div className="card stack">
        <div><b>{dateLong(v.starts_at)}</b>، ساعت <b>{time(v.starts_at)}</b></div>
        <div>پزشک: {v.doctor} · {APPT_TYPE_LABEL[v.type] || ''}</div>
        <div>وضعیت: <b>{STATE[v.status] || v.status}</b>{active && v.patient_confirmed_at && ' · حضور شما ثبت شده'}</div>
      </div>
      {active && ask !== 'cancel' && (
        <div className="card stack">
          {!v.patient_confirmed_at && (
            <form action={confirmVisit.bind(null, token)}><button type="submit">می‌آیم، تأیید می‌کنم</button></form>
          )}
          <a className="btn" href={`/appt/${token}?ask=cancel`}>نمی‌توانم بیایم، لغو نوبت</a>
        </div>
      )}
      {active && ask === 'cancel' && (
        <div className="card stack">
          <b>مطمئنید که می‌خواهید این نوبت را لغو کنید؟</b>
          <form action={cancelVisit.bind(null, token)}><button type="submit">بله، لغو شود</button></form>
          <a className="btn" href={`/appt/${token}`}>نه، برگردم</a>
        </div>
      )}
      {!active && !m && v.status === 'confirmed' && <p className="muted">زمان این نوبت گذشته است.</p>}
    </main>
  );
}
