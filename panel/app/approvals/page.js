import { db } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { confirmAppt, cancelAppt } from '@/lib/actions.js';
import { dateTime, APPT_TYPE_LABEL } from '@/lib/format.js';
import CancelBox from '../CancelBox.js';
import { PageHead, Empty, Avatar, fullName } from '../ui.js';

export const dynamic = 'force-dynamic';

export default async function ApprovalsPage({ searchParams }) {
  await requireStaff();
  const { error } = await searchParams;
  const { rows } = await db.query(`SELECT a.id, a.type, a.created_by, a.request_id, a.replaces_id, sl.starts_at, coalesce(st.name_fa, st.name) AS provider, p.first_name, p.last_name
    FROM appointments a JOIN slots sl ON sl.id = a.slot_id JOIN staff st ON st.id = sl.provider_id JOIN patients p ON p.id = a.patient_id
    WHERE a.status = 'proposed' AND sl.starts_at > now() ORDER BY sl.starts_at`);
  return (
    <>
      <PageHead icon="calendarCheck" tone="blue" title="نوبت‌های منتظر تأیید" sub="دستیار پیشنهاد می‌دهد، انسان تصمیم می‌گیرد. تا تأیید نکنید، نوبت قطعی نیست." />
      {error === 'cancel_reason' && <div className="alert">برای لغو نوبت، دلیل را بنویسید.</div>}
      {rows.length === 0 && <Empty image="empty-calendar">نوبتی منتظر تأیید نیست.</Empty>}
      {rows.map(a => (
        <div key={a.id} className="cb">
          <Avatar name={a.first_name} />
          <span className="grow">
            <b>{a.request_id ? <a href={`/requests/${a.request_id}`}>{fullName(a)}</a> : fullName(a)}</b>
            <div className="small muted">{dateTime(a.starts_at)} · {a.provider} · {APPT_TYPE_LABEL[a.type]}{a.created_by === 'agent' ? ' · پیشنهاد دستیار' : ''}{a.replaces_id ? ' · جایگزین نوبت قبلی' : ''}</div>
          </span>
          <form className="inline" action={confirmAppt.bind(null, a.id, '/approvals')}><button className="primary" type="submit">تأیید نوبت</button></form>
          <CancelBox action={cancelAppt.bind(null, a.id, '/approvals')} />
        </div>
      ))}
    </>
  );
}
