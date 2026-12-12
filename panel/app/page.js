import { db } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { doneCallback } from '@/lib/actions.js';
import { dateTime, waiting, faNum, PRIORITY_LABEL, TYPE_LABEL, STATUS_LABEL, CHANNEL_LABEL, FLAG_LABEL } from '@/lib/format.js';

export const dynamic = 'force-dynamic';

const CHANNEL_ICON = { phone: '📞', instagram: '📷', web: '🌐', sms: '💬', followup: '🩹' };
const avatarOf = r => ([...(r.first_name || '?')].reduce((a, c) => a + c.charCodeAt(0), 0) % 6) + 1;
function todoFor(r) {
  if (r.unreachable_at) return 'بیمار در دسترس نیست؛ راه دیگری برای رسیدن به او پیدا کنید';
  if (r.priority === 'P1') return 'همین الان با بیمار تماس بگیرید';
  if (r.type === 'cancel') return 'نوبت را لغو و درخواست را ببندید';
  if (['new_appointment', 'urgent', 'reschedule', 'post_op'].includes(r.type)) return 'وقت پیشنهادی را ببینید و تأیید کنید';
  if (r.type === 'question') return 'پاسخ بدهید';
  if (r.type === 'complaint') return 'با بیمار تماس بگیرید';
  return 'بررسی کنید';
}


export default async function QueuePage({ searchParams }) {
  await requireStaff();
  const { error } = await searchParams;
  const [{ rows: queue }, { rows: callbacks }, { rows: [counts] }] = await Promise.all([
    db.query('SELECT * FROM queue'),
    db.query(`SELECT c.id, c.phone, c.reason, c.priority, c.due_at, c.request_id, c.attempts, p.first_name, p.last_name
              FROM callbacks c LEFT JOIN patients p ON p.id = c.patient_id WHERE c.status = 'open' ORDER BY c.due_at`),
    db.query(`SELECT
       (SELECT count(*) FROM queue WHERE priority IN ('P1','P2')) AS urgent,
       (SELECT count(*) FROM queue) AS open,
       (SELECT count(*) FROM appointments a JOIN slots s ON s.id = a.slot_id WHERE a.status = 'proposed' AND s.starts_at > now()) AS proposed,
       (SELECT count(*) FROM callbacks WHERE status = 'open') AS callbacks`),
  ]);

  const needsNow = r => r.priority === 'P1' || r.priority === 'P2' || r.overdue;
  const urgent = queue.filter(needsNow);
  const rest = queue.filter(r => !needsNow(r));

  const Item = ({ r }) => (
    <a className={'item' + (r.overdue ? ' overdue' : '') + (r.priority === 'P1' ? ' p1' : r.priority === 'P2' ? ' p2' : '')} href={`/requests/${r.id}`}>
      <span className="av" title={CHANNEL_LABEL[r.channel]}><img src={`/images/avatar-${avatarOf(r)}.png`} alt="" /><i>{CHANNEL_ICON[r.channel] || '•'}</i></span>
      <span className="main">
        <span className="who-line">{r.first_name ? `${r.first_name} ${r.last_name || ''}` : 'ناشناس'}</span>{' '}
        <span className={'badge ' + r.priority}>{PRIORITY_LABEL[r.priority]}</span>{' '}
        <span className="small muted">{TYPE_LABEL[r.type]}</span>
        <div className="what">{r.summary}</div>
        {(r.flags.length > 0 || r.patient_downgrades_90d > 0 || r.unreachable_at) && (
          <span className="chips">
            {r.unreachable_at && <span className="badge P1">۳ تماس برگشتی بی‌پاسخ</span>}
            {r.flags.map(f => <span key={f} className="badge flag">⚠ {FLAG_LABEL[f]}</span>)}
            {r.patient_downgrades_90d > 0 && <span className="badge flag">کاهش اولویت قبلی: {faNum(r.patient_downgrades_90d)}</span>}
          </span>
        )}
        <span className="todo">← {todoFor(r)}</span>
      </span>
      <span className="side-info">
        {waiting(r.created_at)} پیش
        {r.overdue && <div><span className={'badge ' + r.priority}>دیر شده</span></div>}
        <div>{r.assigned_to_name ? `مسئول: ${r.assigned_to_name}` : 'کسی برنداشته'}</div>
      </span>
    </a>
  );

  return (
    <>
      <h1>صندوق ورودی</h1>
      <p className="sub">همه‌ی پیام‌ها و تماس‌های بیماران، از هر کانال، یک‌جا. اول موارد فوری می‌آیند. روی هر مورد بزنید تا ببینید چه کاری لازم است.</p>
      <details className="help">
        <summary>این صفحه چطور کار می‌کند؟</summary>
        <p className="small">مرتب‌سازی: اول اولویت، بعد قدیمی‌ترین. اورژانس بعد از ۵ دقیقه و «همان روز» بعد از ۱ ساعت بدون نتیجه (نوبت یا تماس انجام‌شده) «دیر شده» می‌شود، حتی اگر کسی برداشته باشد. صفحه هر ۲۰ ثانیه خودش تازه می‌شود.</p>
      </details>
      {error === 'admin_only' && <div className="alert">این کار فقط برای مدیر است.</div>}

      <div className="stats">
        <div className={'stat' + (counts.urgent > 0 ? ' hot' : '')}><b>{faNum(counts.urgent)}</b><span>فوری و همان روز</span></div>
        <div className="stat"><b>{faNum(counts.open)}</b><span>درخواست باز</span></div>
        <div className="stat"><b><a href="/calendar">{faNum(counts.proposed)}</a></b><span>نوبت منتظر تأیید شما</span></div>
        <div className="stat"><b>{faNum(counts.callbacks)}</b><span>تماس برگشتی باقی‌مانده</span></div>
      </div>

      <div className={'group-title' + (urgent.length ? ' hot' : '')}>الان باید رسیدگی شود <span className="n">{faNum(urgent.length)}</span></div>
      {urgent.length === 0 && <div className="empty"><img src="/images/empty-inbox.png" alt="" />مورد فوری نداریم. همه‌چیز رسیدگی شده.</div>}
      {urgent.map(r => <Item key={r.id} r={r} />)}

      <div className="group-title">بقیه‌ی درخواست‌ها <span className="n">{faNum(rest.length)}</span></div>
      {rest.length === 0 && <div className="empty">درخواست دیگری نیست.</div>}
      {rest.map(r => <Item key={r.id} r={r} />)}

      <div className="group-title">تماس‌هایی که باید بگیرید <span className="n">{faNum(callbacks.length)}</span></div>
      {callbacks.length === 0 && <div className="empty">تماس برگشتی باز نیست.</div>}
      {callbacks.map(c => (
        <div key={c.id} className={'cb' + (new Date(c.due_at) < new Date() ? ' overdue' : '')}>
          <span className={'badge ' + c.priority}>{PRIORITY_LABEL[c.priority]}</span>
          <span className="grow">
            <b>{c.request_id ? <a href={`/requests/${c.request_id}`}>{c.first_name ? `${c.first_name} ${c.last_name || ''}` : 'ناشناس'}</a> : (c.first_name || 'ناشناس')}</b>
            {' · '}<span dir="ltr">{c.phone}</span>
            <div className="small muted">{c.reason} · موعد: {dateTime(c.due_at)}{c.attempts > 0 && ` · ${faNum(c.attempts)} بار از ۳ جواب نداده`}</div>
          </span>
          <form className="inline" action={doneCallback.bind(null, c.id)}>
            <button className="primary" name="status" value="done" type="submit">تماس گرفتم</button>
            <button name="status" value="no_answer" type="submit">جواب نداد</button>
          </form>
        </div>
      ))}
    </>
  );
}
