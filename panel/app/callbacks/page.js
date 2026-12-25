import { db } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { doneCallback } from '@/lib/actions.js';
import { dateTime, faNum, PRIORITY_LABEL } from '@/lib/format.js';
import { PageHead, Empty, Avatar, fullName } from '../ui.js';

export const dynamic = 'force-dynamic';

export default async function CallbacksPage() {
  await requireStaff();
  const { rows } = await db.query(`SELECT c.id, c.phone, c.reason, c.priority, c.due_at, c.request_id, c.attempts, p.first_name, p.last_name
    FROM callbacks c LEFT JOIN patients p ON p.id = c.patient_id WHERE c.status = 'open' ORDER BY c.due_at`);
  return (
    <>
      <PageHead icon="phoneOut" tone="orange" title="تماس‌هایی که باید بگیرید" sub="به ترتیب موعد. اگر جواب نداد، دوباره در لیست می‌آید؛ بعد از ۳ بار، درخواست با نشان «بی‌پاسخ» باز می‌ماند." />
      {rows.length === 0 && <Empty image="empty-phone">تماس برگشتی باز نیست.</Empty>}
      {rows.map(c => (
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
    </>
  );
}
