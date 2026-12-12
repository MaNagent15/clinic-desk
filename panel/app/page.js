import { db } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { doneCallback } from '@/lib/actions.js';
import { dateTime, waiting, faNum, PRIORITY_LABEL, TYPE_LABEL, STATUS_LABEL, CHANNEL_LABEL, FLAG_LABEL } from '@/lib/format.js';

export const dynamic = 'force-dynamic';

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

  return (
    <>
      <h1>صف درخواست‌ها</h1>
      <p className="sub">ترتیب: اول اولویت، بعد قدیمی‌ترین. P1 بعد از ۵ دقیقه و P2 بعد از ۱ ساعت بدون نتیجه (نوبت یا تماس انجام‌شده) «دیر شده» می‌شود، حتی اگر کسی برداشته باشد. صفحه هر ۲۰ ثانیه تازه می‌شود.</p>
      {error === 'admin_only' && <div className="alert">این کار فقط برای مدیر است.</div>}

      <div className="stats">
        <div className="stat"><b>{faNum(counts.urgent)}</b><span>P1 و P2 باز</span></div>
        <div className="stat"><b>{faNum(counts.open)}</b><span>درخواست باز</span></div>
        <div className="stat"><b><a href="/calendar">{faNum(counts.proposed)}</a></b><span>نوبت منتظر تأیید</span></div>
        <div className="stat"><b>{faNum(counts.callbacks)}</b><span>تماس برگشتی</span></div>
      </div>

      <div className="card table-wrap" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr><th>اولویت</th><th>انتظار</th><th>بیمار</th><th>کانال</th><th>نوع</th><th>خلاصه</th><th>وضعیت</th><th>مسئول</th></tr>
          </thead>
          <tbody>
            {queue.length === 0 && <tr><td colSpan={8} className="muted">صف خالی است.</td></tr>}
            {queue.map(r => (
              <tr key={r.id} className={'row-link' + (r.overdue ? ' overdue' : '')}>
                <td>
                  <span className={'badge ' + r.priority}>{r.priority} · {PRIORITY_LABEL[r.priority]}</span>
                  {r.original_priority && <div className="small muted">قبلاً {r.original_priority}</div>}
                </td>
                <td className="small">{waiting(r.created_at)}{r.overdue && <div className={'badge ' + r.priority}>دیر شده</div>}</td>
                <td><a href={`/requests/${r.id}`}>{r.first_name ? `${r.first_name} ${r.last_name || ''}` : 'ناشناس'}</a></td>
                <td className="small">{CHANNEL_LABEL[r.channel]}</td>
                <td className="small">{TYPE_LABEL[r.type]}</td>
                <td>
                  <a href={`/requests/${r.id}`} style={{ color: 'inherit' }}>{r.summary}</a>
                  {(r.flags.length > 0 || r.patient_downgrades_90d > 0 || r.unreachable_at) && (
                    <div className="chips" style={{ marginTop: 4 }}>
                      {r.unreachable_at && <span className="badge P1">۳ تماس برگشتی بی‌پاسخ</span>}
                      {r.flags.map(f => <span key={f} className="badge flag">⚠ {FLAG_LABEL[f]}</span>)}
                      {r.patient_downgrades_90d > 0 && <span className="badge flag">کاهش اولویت قبلی: {faNum(r.patient_downgrades_90d)}</span>}
                    </div>
                  )}
                </td>
                <td className="small">{STATUS_LABEL[r.status]}</td>
                <td className="small">{r.assigned_to_name || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>تماس‌های برگشتی باز</h2>
      <div className="card table-wrap" style={{ padding: 0 }}>
        <table>
          <thead><tr><th>اولویت</th><th>موعد</th><th>بیمار</th><th>تلفن</th><th>علت</th><th></th></tr></thead>
          <tbody>
            {callbacks.length === 0 && <tr><td colSpan={6} className="muted">تماس برگشتی باز نیست.</td></tr>}
            {callbacks.map(c => (
              <tr key={c.id} className={new Date(c.due_at) < new Date() ? 'overdue' : ''}>
                <td><span className={'badge ' + c.priority}>{c.priority}</span></td>
                <td className="small">{dateTime(c.due_at)}{c.attempts > 0 && <div className="muted">تلاش {faNum(c.attempts)} از ۳ بی‌پاسخ</div>}</td>
                <td>{c.request_id ? <a href={`/requests/${c.request_id}`}>{c.first_name ? `${c.first_name} ${c.last_name}` : 'ناشناس'}</a> : (c.first_name || 'ناشناس')}</td>
                <td dir="ltr" className="small">{c.phone}</td>
                <td className="small">{c.reason}</td>
                <td>
                  <form className="inline" action={doneCallback.bind(null, c.id)}>
                    <button name="status" value="done" type="submit">تماس گرفته شد</button>
                    <button name="status" value="no_answer" type="submit">جواب نداد</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
