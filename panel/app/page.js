import { db } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { waiting, faNum, PRIORITY_LABEL, TYPE_LABEL, STATUS_LABEL, CHANNEL_LABEL, FLAG_LABEL } from '@/lib/format.js';
import { PageHead, Empty, Avatar, fullName, CHANNEL_ICON } from './ui.js';

export const dynamic = 'force-dynamic';

function todoFor(r) {
  if (r.unreachable_at) return 'بیمار در دسترس نیست؛ راه دیگری برای رسیدن به او پیدا کنید';
  if (r.priority === 'P1') return r.phone ? 'همین الان با بیمار تماس بگیرید' : 'همین الان در دایرکت اینستاگرام جواب بدهید';
  if (r.type === 'cancel') return 'نوبت را لغو و درخواست را ببندید';
  if (['new_appointment', 'urgent', 'reschedule', 'post_op'].includes(r.type)) return 'وقت پیشنهادی را ببینید و تأیید کنید';
  if (r.type === 'question') return 'پاسخ بدهید';
  if (r.type === 'complaint') return r.phone ? 'با بیمار تماس بگیرید' : 'در دایرکت جواب بدهید';
  return 'بررسی کنید';
}


export default async function QueuePage({ searchParams }) {
  const me = await requireStaff();
  const { error, f } = await searchParams;
  const [{ rows: queue }, { rows: [counts] }] = await Promise.all([
    db.query('SELECT * FROM queue'),
    db.query(`SELECT
       (SELECT count(*) FROM appointments a JOIN slots s ON s.id = a.slot_id WHERE a.status = 'proposed' AND s.starts_at > now()) AS proposed,
       (SELECT count(*) FROM callbacks WHERE status = 'open') AS callbacks`),
  ]);

  const needsNow = r => r.priority === 'P1' || r.priority === 'P2' || r.overdue;
  const list = f === 'urgent' ? queue.filter(needsNow) : f === 'mine' ? queue.filter(r => r.assigned_to_name === me.name) : queue;
  const urgent = list.filter(needsNow);
  const rest = list.filter(r => !needsNow(r));

  const Item = ({ r }) => (
    <a className={'item' + (r.overdue ? ' overdue' : '') + (r.priority === 'P1' ? ' p1' : r.priority === 'P2' ? ' p2' : '')} href={`/requests/${r.id}`}>
      <Avatar name={r.first_name} badge={CHANNEL_ICON[r.channel]} />
      <span className="main">
        <span className="who-line">{fullName(r)}</span>{' '}
        <span className={'badge ' + r.priority}>{PRIORITY_LABEL[r.priority]}</span>{' '}
        <span className="small muted">{TYPE_LABEL[r.type]} · {CHANNEL_LABEL[r.channel]}</span>
        <div className="what">{r.summary}</div>
        {(r.flags.length > 0 || r.patient_downgrades_90d > 0 || r.unreachable_at) && (
          <span className="chips">
            {r.unreachable_at && <span className="badge P1">۳ تماس برگشتی بی‌پاسخ</span>}
            {r.flags.map(x => <span key={x} className="badge flag">⚠ {FLAG_LABEL[x]}</span>)}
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
      {f === 'urgent' ? <PageHead icon="🚨" tone="red" title="فوری‌ها" sub="اورژانس، همان روز و هر چیزی که دیر شده." />
        : f === 'mine' ? <PageHead icon="🙋" tone="teal" title="کارهای من" sub="درخواست‌هایی که شما برداشته‌اید." />
        : <PageHead icon="📥" title={`سلام ${me.name}`} sub="همه‌ی پیام‌ها و تماس‌های بیماران، از هر کانال. روی هر مورد بزنید." />}
      {error === 'admin_only' && <div className="alert">این کار فقط برای مدیر است.</div>}

      {!f && (
        <div className="stats">
          <a className="stat s-red" href="/?f=urgent"><b>{faNum(queue.filter(needsNow).length)}</b><span>🚨 فوری</span></a>
          <a className="stat s-green" href="/"><b>{faNum(queue.length)}</b><span>📥 درخواست باز</span></a>
          <a className="stat s-blue" href="/approvals"><b>{faNum(counts.proposed)}</b><span>✅ منتظر تأیید شما</span></a>
          <a className="stat s-orange" href="/callbacks"><b>{faNum(counts.callbacks)}</b><span>📲 تماس برگشتی</span></a>
        </div>
      )}

      {list.length === 0 && <Empty image="empty-inbox">کاری در این بخش نیست.</Empty>}
      {urgent.length > 0 && <div className="group-title hot">الان باید رسیدگی شود <span className="n">{faNum(urgent.length)}</span></div>}
      {urgent.map(r => <Item key={r.id} r={r} />)}
      {rest.length > 0 && <div className="group-title">بقیه‌ی درخواست‌ها <span className="n">{faNum(rest.length)}</span></div>}
      {rest.map(r => <Item key={r.id} r={r} />)}
      <details className="help"><summary>ترتیب و «دیر شده» چطور حساب می‌شود؟</summary>
        <p className="small">اول اولویت، بعد قدیمی‌ترین. اورژانس بعد از ۵ دقیقه و «همان روز» بعد از ۱ ساعت بدون نتیجه (نوبت یا تماس انجام‌شده) دیر شده می‌شود، حتی اگر کسی برداشته باشد. صفحه هر ۲۰ ثانیه تازه می‌شود.</p>
      </details>
    </>
  );
}
