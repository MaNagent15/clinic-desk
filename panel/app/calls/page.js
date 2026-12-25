import { db } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { doneCallback } from '@/lib/actions.js';
import { dateTime, faNum, PRIORITY_LABEL } from '@/lib/format.js';
import { PageHead, Empty, Avatar, fullName } from '../ui.js';

export const dynamic = 'force-dynamic';

const OUTCOME = { booked: ['نوبت گرفت', 'okb'], answered: ['پاسخ داده شد', 'okb'], callback: ['تماس برگشتی', 'flag'], emergency: ['اورژانس', 'P1'], dropped: ['قطع شد', 'P2'], missed: ['بی‌پاسخ', 'P2'], transferred: ['وصل به پذیرش', 'P3'] };

export default async function CallsPage({ searchParams }) {
  await requireStaff();
  const { tab } = await searchParams;
  const { rows: cbs } = await db.query(`SELECT c.id, c.phone, c.reason, c.priority, c.due_at, c.request_id, c.attempts, p.first_name, p.last_name
    FROM callbacks c LEFT JOIN patients p ON p.id = c.patient_id LEFT JOIN requests r ON r.id = c.request_id WHERE c.status = 'open' ORDER BY c.priority, coalesce(r.created_at, c.created_at), c.due_at`);
  const showHistory = tab === 'history';
  const { rows } = await db.query(`SELECT c.id, c.from_phone, c.started_at, c.ended_at, c.outcome, c.summary, c.transcript, p.first_name, p.last_name
    FROM calls c LEFT JOIN patients p ON p.id = c.patient_id ORDER BY c.started_at DESC NULLS LAST LIMIT 100`);
  return (
    <>
      <PageHead icon="phone" tone="teal" title="تماس‌ها" sub="تماس‌هایی که باید بگیرید و تاریخچه‌ی تماس‌های رسیده، یک‌جا. خط تلفن واقعی هنوز وصل نیست؛ تاریخچه داده‌ی نمونه است." />
      <div className="tabs" role="tablist" aria-label="تماس‌ها">
        <a className={'btn tab' + (!showHistory ? ' on' : '') + (cbs.length ? ' hot' : '')} href="/calls">باید بگیرید <span className="n">{faNum(cbs.length)}</span></a>
        <a className={'btn tab' + (showHistory ? ' on' : '')} href="/calls?tab=history">تاریخچه‌ی تماس‌ها <span className="n">{faNum(rows.length)}</span></a>
      </div>
      {!showHistory && <>
        {cbs.length === 0 && <Empty image="empty-phone" action={{ href: '/calls?tab=history', label: 'تاریخچه‌ی تماس‌ها' }}>تماس برگشتی باز نیست.</Empty>}
        <p className="small muted">به ترتیب فوریت، بعد زمان درخواست (قدیمی‌تر اول). اگر جواب نداد، دوباره در لیست می‌آید؛ بعد از ۳ بار، درخواست با نشان «بی‌پاسخ» باز می‌ماند.</p>
        {cbs.map(c => (
          <div key={c.id} className={'cb' + (new Date(c.due_at) < new Date() ? ' overdue' : '')}>
            <Avatar name={c.first_name} />
            <span className="grow">
              <b>{c.request_id ? <a href={`/requests/${c.request_id}`}>{fullName(c)}</a> : fullName(c)}</b>{' '}
              <span className={'badge ' + c.priority}>{PRIORITY_LABEL[c.priority]}</span>
              <div className="small muted">{c.reason} · موعد: {dateTime(c.due_at)}{c.attempts > 0 && ` · ${faNum(c.attempts)} بار از ۳ جواب نداده`}</div>
            </span>
            <a className="btn" dir="ltr" href={`tel:${c.phone}`}>{c.phone}</a>
            <form className="inline" action={doneCallback.bind(null, c.id)}>
              <button className="primary" name="status" value="done" type="submit">تماس گرفتم</button>
              <button name="status" value="no_answer" type="submit">جواب نداد</button>
            </form>
          </div>
        ))}
      </>}
      {showHistory && <>
      {rows.length === 0 && <Empty image="empty-phone">تماسی ثبت نشده.</Empty>}
      {rows.map(c => {
        const [label, cls] = OUTCOME[c.outcome] || ['بدون نتیجه', 'P4'];
        const secs = c.started_at && c.ended_at ? Math.round((c.ended_at - c.started_at) / 1000) : null;
        return (
          <div key={c.id} className="cb">
            <Avatar name={c.first_name} badge="📞" />
            <span className="grow">
              <b>{fullName(c)}</b> <span className={'badge ' + cls}>{label}</span>
              <div className="small">{c.summary || '—'}</div>
              <div className="small muted">{dateTime(c.started_at)}{secs != null && ` · ${faNum(secs)} ثانیه`}{c.from_phone && <> · <span dir="ltr">{c.from_phone}</span></>}</div>
              {c.transcript && <details className="help"><summary>متن تماس</summary><div className="quote" dir="auto">{c.transcript}</div></details>}
            </span>
          </div>
        );
      })}
      </>}
    </>
  );
}
