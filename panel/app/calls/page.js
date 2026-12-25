import { db } from '@/lib/db.js';
import { requireStaff } from '@/lib/auth.js';
import { dateTime, faNum } from '@/lib/format.js';
import { PageHead, Empty, Avatar, fullName } from '../ui.js';

export const dynamic = 'force-dynamic';

const OUTCOME = { booked: ['نوبت گرفت', 'okb'], answered: ['پاسخ داده شد', 'okb'], callback: ['تماس برگشتی', 'flag'], emergency: ['اورژانس', 'P1'], dropped: ['قطع شد', 'P2'], missed: ['بی‌پاسخ', 'P2'], transferred: ['وصل به پذیرش', 'P3'] };

export default async function CallsPage() {
  await requireStaff();
  const { rows } = await db.query(`SELECT c.id, c.from_phone, c.started_at, c.ended_at, c.outcome, c.summary, c.transcript, p.first_name, p.last_name
    FROM calls c LEFT JOIN patients p ON p.id = c.patient_id ORDER BY c.started_at DESC NULLS LAST LIMIT 100`);
  return (
    <>
      <PageHead icon="phone" tone="teal" title="تماس‌های تلفنی" sub="هر تماس با نتیجه و خلاصه‌اش. خط تلفن واقعی هنوز وصل نیست؛ این‌ها داده‌ی نمونه‌اند." />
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
    </>
  );
}
